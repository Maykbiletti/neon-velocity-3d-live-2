// Hindernisse und Extras auf der Strecke: Drohnen, Sperren, Pendel, Laser-Gates,
// Pickups, Powerups, Glatteis. Alles laeuft auf Streckenkoordinaten (s, lat).
//
// Der Verkehr ist ein eigenes System (traffic.js) und wird hier nicht verwaltet.

import * as THREE from 'three';
import { roadToWorld, LANES, DRIVE_MIN, DRIVE_MAX, sampleRoad } from './road.js';
import {
  buildDrone, buildBarrier, buildPendulum, buildLaserGate, buildPickup, buildSlick
} from './obstacleModels.js';

const SPAN = 520;           // Vorausbereich, in dem Hindernisse erzeugt werden
const DESPAWN = 60;         // hinter dem Auto entfernt

// Im Endlos-Modus waechst die Zone unbegrenzt. Damit der Abstand zwischen den
// Hindernissen nie negativ wird (Endlosschleife im Planer), wird die Zone fuer
// die Abstandsberechnung auf 5 gedeckelt – darueber bleibt die Dichte konstant.
const SPACING_ZONE_CAP = 5;
const MIN_SPACING = 22;

export class Obstacles {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.t = 0;
    this.spawnAt = 260;      // naechste Streckenstelle fuer ein neues Hindernis
    this.currentZone = 1;
    this.lastKind = '';
  }

  reset(carS) {
    for (const it of this.items.slice()) this.remove(it);
    this.items = [];
    this.t = 0;
    this.spawnAt = carS + 230;
    this.currentZone = 1;
    this.lastKind = '';
  }

  // laterale Zufallsposition auf einer der Fahrspuren (leichte Streuung)
  laneLat(rng) {
    const lane = LANES[Math.floor(rng() * LANES.length)];
    return lane;
  }

  place(it, s, lat) {
    it.s = s;
    it.lat = lat;
    const p = roadToWorld(s, lat, 0, scratch);
    it.mesh.group.position.set(p.x, p.y + (it.y || 0), p.z);
    it.mesh.group.rotation.set(0, p.h + (it.rotY || 0), 0);
    it.worldX = p.x;
    it.worldY = p.y;
    it.worldZ = p.z;
  }

  // ---------- Erzeugen ----------
  addDrone(s, lat, kind) {
    const zone = this.currentZone;
    const m = buildDrone(zone);
    const it = {
      kind: kind || 'drone', mesh: m, radius: 1.4, y: 1.1, baseY: 1.1,
      bob: 0.3 + Math.random() * 0.3, phase: Math.random() * 6.28, vx: 0, rotY: 0
    };
    this.place(it, s, lat);
    if (kind === 'chaser') {
      it.radius = 1.4;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.06, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff2244, emissiveIntensity: 2.4 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.5;
      m.group.add(ring);
    }
    this.items.push(it);
    return it;
  }

  addBarrier(s) {
    const m = buildBarrier();
    const it = { kind: 'barrier', mesh: m, radius: 1.7, y: 0, vx: (Math.random() < 0.5 ? -1 : 1) * (2.0 + Math.random() * 1.6) };
    this.place(it, s, 6.1);
    this.items.push(it);
    return it;
  }

  addPendulum(s) {
    const m = buildPendulum();
    const side = Math.random() < 0.5 ? -1 : 1;
    const it = {
      kind: 'pendulum', mesh: m, pivotLat: side > 0 ? DRIVE_MAX + 0.4 : DRIVE_MIN - 0.4,
      dir: side, armLen: 12, angle: 0, speed: 1.4 + Math.random() * 0.8,
      amp: 1.0 + Math.random() * 0.2, phase: Math.random() * 6.28
    };
    this.place(it, s, it.pivotLat);
    this.items.push(it);
    return it;
  }

  addLaserGate(s) {
    const freeCount = this.currentZone === 1 ? 2 : 1;
    const shuffled = [...LANES].sort(() => Math.random() - 0.5);
    const free = shuffled.slice(0, freeCount);
    const list = [];
    // Strahlen zwischen den freien Spuren (breite 2.7, mittig zwischen den Spuren)
    const all = [LANES[0] + 1.8, LANES[1], LANES[2] - 1.8];
    for (const c of all) {
      const coversFree = free.some((f) => Math.abs(f - c) < 1.6);
      if (!coversFree) list.push({ center: c, width: 3.2, min: c - 1.6, max: c + 1.6 });
    }
    const beams = { width: DRIVE_MAX - DRIVE_MIN, list };
    const m = buildLaserGate(beams, free);
    const it = { kind: 'laser', mesh: m, beams: list, radius: 1.6, y: 0 };
    this.place(it, s, 0);
    it.lat = 0;
    this.items.push(it);
    return it;
  }

  addPickup(s, lat) {
    const m = buildPickup('pickup');
    const it = { kind: 'pickup', mesh: m, radius: 1.2, y: 0.85, laneLat: lat };
    this.place(it, s, lat);
    this.items.push(it);
    return it;
  }

  addPowerup(kind, s, lat) {
    const m = buildPickup(kind);
    const it = { kind, mesh: m, radius: 1.2, y: 0.9, laneLat: lat };
    this.place(it, s, lat);
    this.items.push(it);
    return it;
  }

  addSlick(s, lat) {
    const m = buildSlick();
    const it = { kind: 'slick', mesh: m, radius: 2.2, y: 0 };
    this.place(it, s, lat);
    this.items.push(it);
    return it;
  }

  // ---------- Erzeugungsplan ----------
  // Erzeugt neue Hindernisse bis in den Vorausbereich. spacing haengt von Zone ab.
  planSpawns(carS, zone, difficulty, dayFactor) {
    const rng = Math.random;
    const maxS = carS + SPAN;
    while (this.spawnAt < maxS) {
      const s = this.spawnAt;
      if (s > carS + 140) {
        const night = dayFactor < 0.5;
        // Zone fuer die Dichte deckeln: nie enger als MIN_SPACING.
        const z = Math.min(zone, SPACING_ZONE_CAP);
        this.spawnAt += Math.max(MIN_SPACING, 95 - z * 14) + rng() * 40;
        this.spawnOne(s, zone, difficulty, night);
      } else {
        this.spawnAt += 80;
      }
    }
  }

  spawnOne(s, zone, difficulty, night) {
    const r = Math.random();
    // Verkehrsnaehe: Hindernisse nicht direkt auf eine Fahrspur mit Verkehr setzen
    const lat = this.laneLat(Math.random);
    if (r < 0.34) {
      // Drone (einzeln), Paar oder bewegte Drohne
      if (zone === 1) {
        this.addDrone(s, lat, 'drone');
      } else if (r < 0.14) {
        this.addDrone(s, lat, 'moving').vx = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 1.4);
      } else if (r < 0.24) {
        const lanes = [...LANES].sort(() => Math.random() - 0.5);
        this.addDrone(s, lanes[0], 'drone');
        this.addDrone(s, lanes[1], 'drone');
      } else if (r < 0.30 && zone >= 2) {
        this.addDrone(s, lat, 'chaser');
      } else {
        this.addDrone(s, lat, 'drone');
      }
    } else if (r < 0.46) {
      this.addBarrier(s);
    } else if (r < 0.54 && zone >= 2) {
      this.addPendulum(s);
    } else if (r < 0.60 && zone >= 3) {
      this.addLaserGate(s);
    } else if (r < 0.70) {
      this.addSlick(s, lat);
    } else if (r < 0.88) {
      // Pickup-Reihe auf einer Spur (3 Stueck im Abstand)
      const lane = LANES[Math.floor(Math.random() * LANES.length)];
      const count = 3;
      for (let k = 0; k < count; k++) this.addPickup(s + k * 16, lane);
    } else if (r < 0.95) {
      this.addPowerup('shield', s, lat);
    } else {
      this.addPowerup('magnet', s, lat);
    }
  }

  // ---------- Update ----------
  update(delta, car, zone, difficulty, dayFactor) {
    this.t += delta;
    this.currentZone = zone;
    const carS = car.s;
    const carLat = car.lat;
    let nearMisses = 0;

    // neue Hindernisse planen
    this.planSpawns(carS, zone, difficulty, dayFactor);

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const g = it.mesh.group;

      // Bewegung je Typ
      if (it.kind === 'drone' || it.kind === 'chaser') {
        g.position.y = it.worldY + it.y + Math.sin(this.t * 2.2 + it.phase) * it.bob;
        if (it.vx) {
          it.lat += it.vx * delta;
          if (it.lat > DRIVE_MAX - 1.5) it.vx = -Math.abs(it.vx);
          if (it.lat < DRIVE_MIN + 1.5) it.vx = Math.abs(it.vx);
          this.reproject(it);
        }
        g.rotation.y += delta * 1.5;
        for (const r of it.mesh.rotors) r.rotation.y += delta * 42;
        it.mesh.blink.material.color.setHex(Math.sin(this.t * 6) > 0 ? 0xff3b2f : 0x220000);
        if (it.kind === 'chaser') {
          // steuert aktiv auf die Fahrspur des Spielers zu (aufholend, aber langsamer)
          const latErr = carLat - it.lat;
          it.lat += Math.max(-3.0 * delta, Math.min(3.0 * delta, latErr * 0.5));
          this.reproject(it);
        }
      } else if (it.kind === 'barrier') {
        it.lat += it.vx * delta;
        if (it.lat > DRIVE_MAX - 2.0) it.vx = -Math.abs(it.vx);
        if (it.lat < DRIVE_MIN + 2.0) it.vx = Math.abs(it.vx);
        this.reproject(it);
        it.mesh.warn.material.color.setHex(Math.sin(this.t * 7) > 0 ? 0xffb300 : 0x441100);
      } else if (it.kind === 'pendulum') {
        it.angle = Math.sin(this.t * it.speed + it.phase) * it.amp;
        g.rotation.y = it.angle;
        it.mesh.light.material.color.setHex(Math.sin(this.t * 8) > 0 ? 0xff3b2f : 0x550000);
      } else if (it.kind === 'laser') {
        it.mesh.beamMat.emissiveIntensity = 2.2 + Math.sin(this.t * 10) * 0.8;
      } else if (it.kind === 'slick') {
        it.mesh.ring.rotation.z += delta * 1.4;
      } else {
        // Pickups/Powerups: drehen und im Takt schweben
        g.rotation.y += delta * 2.2;
        it.mesh.ring.rotation.z += delta * 1.6;
        g.position.y = it.worldY + it.y + Math.sin(this.t * 3 + (it.s || 0) * 0.1) * 0.12;
      }

      // Near Miss: knapp passiert, ohne Beruehrung
      if (it.kind !== 'pickup' && it.kind !== 'shield' && it.kind !== 'magnet' && it.kind !== 'slick' && !it.passed) {
        const ds = it.s - carS;
        if (ds < 0 && ds > -3.5) {
          it.passed = true;
          const covered = this.coversLat(it, carLat);
          const dLat = Math.abs(it.lat - carLat);
          if (!covered && dLat < 3.6) nearMisses++;
        }
      }

      // hinter dem Auto entsorgen
      if (it.s < carS - DESPAWN) this.remove(it);
    }

    return { nearMisses };
  }

  // Aktualisiert die Weltposition eines bewegten Hindernisses
  reproject(it) {
    const p = roadToWorld(it.s, it.lat, 0, scratch);
    it.worldX = p.x; it.worldY = p.y; it.worldZ = p.z;
    it.mesh.group.position.x = p.x;
    it.mesh.group.position.z = p.z;
  }

  // Trifft eine laterale Position dieses Hindernis?
  coversLat(it, lat) {
    if (it.kind === 'pendulum') {
      const tip = it.armLen * Math.sin(it.angle) * it.dir;
      const min = Math.min(it.pivotLat, it.pivotLat - tip);
      const max = Math.max(it.pivotLat, it.pivotLat - tip);
      return lat >= min - 0.3 && lat <= max + 0.3;
    }
    if (it.kind === 'laser') {
      return it.beams.some((b) => lat > b.min && lat < b.max);
    }
    return Math.abs(it.lat - lat) < (it.radius || 1.5);
  }

  // ---------- Kollisionen ----------
  // car: { s, lat, length, width } ; opts: { shield }
  checkCollisions(car, opts) {
    const shield = !!(opts && opts.shield);
    let hit = null;
    let shieldBreak = false;
    let collected = 0;
    let gotShield = false;
    let gotMagnet = false;
    let slick = false;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const ds = Math.abs(it.s - car.s);
      const lenSum = (car.length * 0.5 + (it.kind === 'laser' ? 0.6 : it.kind === 'slick' ? 2.0 : 1.6));
      if (ds > lenSum) continue;

      if (it.kind === 'slick') {
        if (this.coversLat(it, car.lat) && ds < 2.0) {
          slick = true;
          this.remove(it);
        }
        continue;
      }

      const covered = this.coversLat(it, car.lat);
      if (!covered) continue;

      if (it.kind === 'pickup') {
        this.remove(it);
        collected++;
      } else if (it.kind === 'shield') {
        this.remove(it);
        gotShield = true;
      } else if (it.kind === 'magnet') {
        this.remove(it);
        gotMagnet = true;
      } else if (shield) {
        shieldBreak = true;
        this.remove(it);
      } else {
        hit = it;
        break;
      }
    }
    return { hit, shieldBreak, collected, gotShield, gotMagnet, slick };
  }

  remove(it) {
    this.scene.remove(it.mesh.group);
    it.mesh.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    const idx = this.items.indexOf(it);
    if (idx !== -1) this.items.splice(idx, 1);
  }
}

const scratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
