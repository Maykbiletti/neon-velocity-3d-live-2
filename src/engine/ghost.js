// Geist (Ghost): zeichnet die beste eigene Fahrt auf und laesst sie im
// naechsten Lauf als halbtransparentes Fahrzeug parallel mitfahren.
// Aufgezeichnet werden Streckenkoordinate, Querlage und Gierwinkel bei 20 Hz,
// gespeichert wird die beste Runde mit der hoechsten Punktzahl.

import * as THREE from 'three';
import { buildCarModel } from './carModel.js';
import { roadToWorld } from './road.js';
import { loadSettings } from '../gameSettings.js';

const GHOST_KEY = 'neon-velocity-3d-ghost-v1';
const SAMPLE_DT = 0.05;        // 20 Messpunkte pro Sekunde
const MAX_SECONDS = 120;       // laengste gespeicherte Bestzeit
const STRIDE = 4;              // t, s, lat, psi je Messpunkt
const MAX_VALUES = Math.round(MAX_SECONDS / SAMPLE_DT) * STRIDE;

const poseScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };

export class Ghost {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.modelKey = null;
    this.best = this.loadBest();
    this.data = this.best ? this.best.data : null;
    this.rec = null;
    this.lastRecT = -1;
    this.cursor = 0;
  }

  loadBest() {
    try {
      const raw = localStorage.getItem(GHOST_KEY);
      if (!raw) return null;
      const g = JSON.parse(raw);
      if (!g || !Array.isArray(g.data) || g.data.length < STRIDE * 10) return null;
      if (typeof g.score !== 'number' || !isFinite(g.score) || g.score <= 0) return null;
      if (g.data.length > MAX_VALUES) g.data = g.data.slice(0, MAX_VALUES);
      return g;
    } catch (e) { return null; }
  }

  // Neuer Lauf: Aufzeichnung beginnen, Geist an den Start stellen.
  // Der Geist ist im Menue abschaltbar. Ist er aus, wird weder gezeichnet
  // noch mitgefahren noch ein Bestlauf gespeichert.
  startRun() {
    this.enabled = !!loadSettings().ghost;
    if (!this.enabled) {
      this.rec = null;
      this.hide();
      return;
    }
    this.rec = [];
    this.lastRecT = -1;
    this.cursor = 0;
    if (this.best && this.best.data && this.best.data.length >= STRIDE) {
      this.showMesh(this.best.model, this.best.paint);
      this.update(0);
    } else {
      this.hide();
    }
  }

  // Ein Messpunkt waehrend der Fahrt (wird auf 20 Hz ausgeduennt).
  recordSample(t, s, lat, psi) {
    if (!this.rec) return;
    if (this.rec.length + STRIDE > MAX_VALUES) return;
    if (t - this.lastRecT < SAMPLE_DT) return;
    this.lastRecT = t;
    this.rec.push(
      Math.round(t * 100) / 100,
      Math.round(s * 100) / 100,
      Math.round(lat * 100) / 100,
      Math.round(psi * 1000) / 1000
    );
  }

  // Laufende Aufzeichnung als neuen Geist uebernehmen, wenn sie besser ist.
  submit(score, model, paint) {
    const rec = this.rec;
    this.rec = null;
    if (!rec || rec.length < STRIDE * 10) return false;
    const value = Math.floor(score);
    if (value <= 0) return false;
    if (this.best && value <= this.best.score) return false;
    this.best = { score: value, model: model || 'phantom', paint: paint || 'blue', data: rec };
    this.data = rec;
    this.cursor = 0;
    try { localStorage.setItem(GHOST_KEY, JSON.stringify(this.best)); } catch (e) { /* Speicher voll oder gesperrt */ }
    return true;
  }

  // Geist entsprechend der Laufzeit positionieren (Zwischenwerte linear).
  update(t) {
    if (!this.group || !this.group.visible || !this.data) return;
    const d = this.data;
    const n = d.length;
    if (n < STRIDE) return;
    let i = this.cursor;
    if (i > n - STRIDE) i = n - STRIDE;
    if (i < 0) i = 0;
    while (i + STRIDE < n && d[i + STRIDE] <= t) i += STRIDE;
    while (i >= STRIDE && d[i] > t) i -= STRIDE;
    this.cursor = i;

    const t0 = d[i];
    let s = d[i + 1];
    let lat = d[i + 2];
    let psi = d[i + 3];
    if (i + STRIDE < n && t > t0) {
      const t1 = d[i + STRIDE];
      const span = t1 - t0;
      if (span > 0) {
        const f = Math.max(0, Math.min(1, (t - t0) / span));
        s += (d[i + STRIDE + 1] - s) * f;
        lat += (d[i + STRIDE + 2] - lat) * f;
        psi += (d[i + STRIDE + 3] - psi) * f;
      }
    }

    const p = roadToWorld(s, lat, 0, poseScratch);
    this.group.position.set(p.x, p.y, p.z);
    this.group.rotation.set(0, p.h + psi, 0);
  }

  showMesh(model, paint) {
    const key = (model || 'phantom') + '|' + (paint || 'blue');
    if (this.group && this.modelKey === key) { this.group.visible = true; return; }
    this.disposeMesh();
    const built = buildCarModel(key.split('|')[0], 0x7df9ff);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x7df9ff, transparent: true, opacity: 0.3,
      depthWrite: false, side: THREE.DoubleSide
    });
    const lights = [];
    built.group.traverse((o) => {
      if (o.isLight) { lights.push(o); return; }
      if (o.isMesh) {
        o.material = ghostMat;
        o.castShadow = false;
        o.receiveShadow = false;
        o.renderOrder = 2;
      }
    });
    for (const l of lights) l.removeFromParent();
    if (built.parts && built.parts.shieldMesh) built.parts.shieldMesh.visible = false;
    this.ghostMat = ghostMat;
    this.group = built.group;
    this.modelKey = key;
    this.scene.add(this.group);
  }

  hide() {
    if (this.group) this.group.visible = false;
  }

  disposeMesh() {
    if (!this.group) return;
    const mats = new Set();
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m));
        else mats.add(o.material);
      }
    });
    mats.forEach((m) => m.dispose());
    this.group.removeFromParent();
    this.group = null;
    this.modelKey = null;
  }
}
