import * as THREE from 'three';
import {
  sampleRoad, roadToWorld, ROAD_HALF, SIDEWALK_INNER, SIDEWALK_OUTER,
  inTunnel, onBridge, hasOncoming, districtAt
} from './road.js';
import { makeFacadeTexture, makeRoadSignTexture, makeWaterTexture } from './roadTextures.js';
import {
  PED_COUNT,
  buildTunnel, buildBridge, buildWater, buildPedestrians,
  updateTunnel, updateBridge, updateWater, updatePedestrians
} from './worldProps.js';

// Stadt und Umgebung entlang der Strecke. Alles haengt an der Streckenkoordinate s
// (nicht an einer festen Weltposition), damit die Kurven und Hoehen stimmen.
// Gesegelt wird in einem rollierenden Fenster von BLOCK_LEN Metern.

const BLOCK_LEN = 24;          // Laenge eines Strassenblocks
const BLOCK_COUNT = 46;        // sichtbares Fenster: 1104 m
const LAMP_STEP = 48;          // Laternenabstand
const TREE_STEP = 72;
const BUILDING_STEP = 44;

const NIGHT_FOG = new THREE.Color(0x0a0c18);
const DAY_FOG = new THREE.Color(0x9fc4e8);

export class World {
  constructor(scene) {
    this.scene = scene;
    this.dummy = new THREE.Object3D();
    this.dayFactor = 0;
    this.wet = 0;

    // Fassaden-Texturen (Nacht/Tag, 3 Varianten)
    this.facadeNight = [0, 1, 2].map((v) => makeFacadeTexture('night', v));
    this.facadeDay = [0, 1, 2].map((v) => makeFacadeTexture('day', v));

    this.buildBuildings();
    this.buildLamps();
    this.buildTrees();
    this.buildSigns();
    buildTunnel(this);
    buildBridge(this);
    buildWater(this);
    buildPedestrians(this);
  }

  // Laenge des sichtbaren Fensters in Metern (fuer Fussgaenger-Umlauf)
  windowLength() { return BLOCK_COUNT * BLOCK_LEN; }

  // ---------------- Gebaeude ----------------
  buildBuildings() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: this.facadeNight[0],
      emissiveMap: this.facadeNight[0],
      emissive: 0xffffff,
      emissiveIntensity: 1.6,
      roughness: 0.62,
      metalness: 0.25
    });
    this.buildingCount = BLOCK_COUNT * 2;
    this.buildings = new THREE.InstancedMesh(geo, this.buildingMat, this.buildingCount);
    this.buildings.frustumCulled = false;
    this.buildings.castShadow = false;
    this.buildings.receiveShadow = true;
    this.scene.add(this.buildings);
    this.bInfo = [];
  }

  // ---------------- Laternen ----------------
  buildLamps() {
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 8.2, 6);
    poleGeo.translate(0, 4.1, 0);
    const armGeo = new THREE.BoxGeometry(2.2, 0.12, 0.12);
    const headGeo = new THREE.BoxGeometry(1.1, 0.16, 0.42);
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x23262e, metalness: 0.7, roughness: 0.45 });
    this.lampHeadMat = new THREE.MeshStandardMaterial({
      color: 0xfff1cc, emissive: 0xffd9a0, emissiveIntensity: 3.2, roughness: 0.3
    });
    const n = Math.ceil((BLOCK_COUNT * BLOCK_LEN) / LAMP_STEP) * 2;
    this.lampPoles = new THREE.InstancedMesh(poleGeo, this.poleMat, n);
    this.lampArms = new THREE.InstancedMesh(armGeo, this.poleMat, n);
    this.lampHeads = new THREE.InstancedMesh(headGeo, this.lampHeadMat, n);
    for (const m of [this.lampPoles, this.lampArms, this.lampHeads]) {
      m.frustumCulled = false;
      this.scene.add(m);
    }
    this.lampZ = [];
    for (let i = 0; i < n; i++) this.lampZ.push(i * LAMP_STEP / 2);
  }

  // ---------------- Baeume ----------------
  buildTrees() {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 3.0, 6);
    trunkGeo.translate(0, 1.5, 0);
    const crownGeo = new THREE.IcosahedronGeometry(1.5, 0);
    this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: 0.95 });
    this.crownMat = new THREE.MeshStandardMaterial({ color: 0x24603a, roughness: 0.92, flatShading: true });
    const n = Math.ceil((BLOCK_COUNT * BLOCK_LEN) / TREE_STEP);
    this.trees = new THREE.InstancedMesh(trunkGeo, this.trunkMat, n);
    this.crowns = new THREE.InstancedMesh(crownGeo, this.crownMat, n);
    this.trees.frustumCulled = false;
    this.crowns.frustumCulled = false;
    this.scene.add(this.trees);
    this.scene.add(this.crowns);
  }

  // ---------------- Schilder ----------------
  buildSigns() {
    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.7, roughness: 0.4 });
    const gantryGeo = new THREE.BoxGeometry(ROAD_HALF * 2, 0.35, 0.45);
    const pillarGeo = new THREE.BoxGeometry(0.45, 8.5, 0.45);
    this.gantries = new THREE.InstancedMesh(gantryGeo, gantryMat, 2);
    this.gantryPoles = new THREE.InstancedMesh(pillarGeo, gantryMat, 4);
    this.gantries.frustumCulled = false;
    this.gantryPoles.frustumCulled = false;
    this.scene.add(this.gantries);
    this.scene.add(this.gantryPoles);

    // Schildtafeln (Geschwindigkeit, Tunnel, Ausfahrt)
    this.signMeshes = [];
    const specs = [
      { text: '120', kind: 'speed', s: 220 },
      { text: '100', kind: 'speed', s: 420 },
      { text: '80', kind: 'speed', s: 560 },
      { text: 'TUNNEL', kind: 'tunnel', s: 330 },
      { text: 'AUSFAHRT', kind: 'exit', s: 610 }
    ];
    for (const sp of specs) {
      const mat = new THREE.MeshBasicMaterial({
        map: makeRoadSignTexture(sp.text, sp.kind),
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), mat);
      mesh.rotation.y = Math.PI;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.signMeshes.push({ mesh, sOff: sp.s });
    }

    // Leitpfosten mit Reflektor (alle 48 m beidseitig)
    const postGeo = new THREE.BoxGeometry(0.16, 0.9, 0.1);
    const reflGeo = new THREE.BoxGeometry(0.12, 0.16, 0.12);
    this.delineatorMat = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.6 });
    this.reflectorMat = new THREE.MeshStandardMaterial({
      color: 0xfff4c0, emissive: 0xffe08a, emissiveIntensity: 2.2, roughness: 0.3
    });
    const dn = Math.ceil((BLOCK_COUNT * BLOCK_LEN) / LAMP_STEP) * 2;
    this.delineators = new THREE.InstancedMesh(postGeo, this.delineatorMat, dn);
    this.reflectors = new THREE.InstancedMesh(reflGeo, this.reflectorMat, dn);
    this.delineators.frustumCulled = false;
    this.reflectors.frustumCulled = false;
    this.scene.add(this.delineators);
    this.scene.add(this.reflectors);
  }

  // ---------------- Tunnel ----------------
  // Tunnel, Bruecke, Wasser und Fussgaenger liegen in worldProps.js.
  // ---------------- Update ----------------
  update(delta, carS, dayFactor, wet, now) {
    const df = this.dayFactor + ((dayFactor || 0) - this.dayFactor) * Math.min(1, delta * 2.2);
    this.dayFactor = df;
    this.wet = wet || 0;
    const horizon = carS + 70;       // was vor dem Auto liegt
    const back = carS - 40;          // etwas hinter dem Auto

    this.updateBuildings(carS, df);
    this.updateLamps(carS, df);
    this.updateTrees(carS);
    this.updateSigns(carS, df);
    updateTunnel(this, carS);
    updateBridge(this, carS);
    updateWater(this, carS);
    updatePedestrians(this, delta, carS, now);

    // Materialien Tag/Nacht
    const ftex = df > 0.5 ? this.facadeDay[0] : this.facadeNight[0];
    if (this.buildingMat.map !== ftex) {
      this.buildingMat.map = ftex;
      this.buildingMat.emissiveMap = ftex;
      this.buildingMat.needsUpdate = true;
    }
    this.buildingMat.emissiveIntensity = 1.55 * (1 - df * 0.93);
    this.lampHeadMat.emissiveIntensity = 3.2 * (1 - df * 0.9);
    this.reflectorMat.emissiveIntensity = 2.2 * (1 - df * 0.85);
    this.tunnelLightMat.emissiveIntensity = 3.0 * (1 - df * 0.4);
    this.waterColorShift(df);
  }

  waterColorShift(df) {
    this.waterMat.color.setHex(df > 0.5 ? 0x3b7ca8 : 0x1b3a55);
    this.waterTex.offset.x = (this.waterTex.offset.x + 0.0006) % 1;
  }

  updateBuildings(carS, df) {
    const d = this.dummy;
    const first = Math.floor((carS - 60) / BUILDING_STEP);
    for (let i = 0; i < this.buildingCount; i++) {
      const k = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const s = (first + k) * BUILDING_STEP + (side < 0 ? 0 : BUILDING_STEP / 2);
      const dist = Math.abs(s - carS);
      const inTun = inTunnel(s);
      const onBrd = onBridge(s);
      const district = districtAt(s);
      const heightSeed = pseudo(s, side);
      const w = 16 + (heightSeed % 10);
      const depth = 14 + ((heightSeed >> 3) % 14);
      const h = (district === 'industrial' ? 14 : district === 'residential' ? 18 : 30) + ((heightSeed >> 5) % 46);
      const lat = side * (ROAD_HALF + 26 + depth / 2 + (heightSeed % 10));
      const p = roadToWorld(s, lat, 0, this.point || (this.point = {}));
      const visible = dist < 900 && !inTun;
      const scaleY = onBrd ? 0.001 : visible ? 1 : 0.001;
      d.position.set(p.x, p.y + (h / 2) * scaleY, p.z);
      d.rotation.set(0, p.h, 0);
      d.scale.set(w, h * scaleY, depth);
      d.updateMatrix();
      this.buildings.setMatrixAt(i, d.matrix);
    }
    this.buildings.instanceMatrix.needsUpdate = true;
  }

  updateLamps(carS, df) {
    const d = this.dummy;
    const n = this.lampZ.length;
    const base = Math.floor((carS - 40) / (LAMP_STEP / 2));
    for (let i = 0; i < n; i++) {
      const s = (base + i) * (LAMP_STEP / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const lat = side * (ROAD_HALF + 2.4);
      const p = roadToWorld(s, lat, 0, this.point || (this.point = {}));
      const hidden = inTunnel(s) || onBridge(s);
      const sc = hidden ? 0.001 : 1;
      // Pfosten
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(0, p.h, 0);
      d.scale.set(sc, sc, sc);
      d.updateMatrix();
      this.lampPoles.setMatrixAt(i, d.matrix);
      // Arm zeigt zur Fahrbahn
      const armLat = lat - side * 1.1;
      const pa = roadToWorld(s, armLat, 0, this.point2 || (this.point2 = {}));
      d.position.set(pa.x, pa.y + 8.1, pa.z);
      d.rotation.set(0, pa.h, 0);
      d.updateMatrix();
      this.lampArms.setMatrixAt(i, d.matrix);
      // Leuchte
      const headLat = lat - side * 2.0;
      const ph = roadToWorld(s, headLat, 0, this.point3 || (this.point3 = {}));
      d.position.set(ph.x, ph.y + 8.0, ph.z);
      d.rotation.set(0, ph.h, 0);
      d.updateMatrix();
      this.lampHeads.setMatrixAt(i, d.matrix);
    }
    this.lampPoles.instanceMatrix.needsUpdate = true;
    this.lampArms.instanceMatrix.needsUpdate = true;
    this.lampHeads.instanceMatrix.needsUpdate = true;
  }

  updateTrees(carS) {
    const d = this.dummy;
    const n = this.trees.count;
    const base = Math.floor((carS - 40) / TREE_STEP);
    for (let i = 0; i < n; i++) {
      const s = (base + i) * TREE_STEP + 20;
      const side = i % 2 === 0 ? -1 : 1;
      const lat = side * (ROAD_HALF + 6.5);
      const p = roadToWorld(s, lat, 0, this.point || (this.point = {}));
      const skip = inTunnel(s) || onBridge(s);
      const sc = skip ? 0.001 : 1;
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(0, p.h, 0);
      d.scale.set(sc, sc, sc);
      d.updateMatrix();
      this.trees.setMatrixAt(i, d.matrix);
      d.position.set(p.x, p.y + 3.4, p.z);
      d.updateMatrix();
      this.crowns.setMatrixAt(i, d.matrix);
    }
    this.trees.instanceMatrix.needsUpdate = true;
    this.crowns.instanceMatrix.needsUpdate = true;
  }

  updateSigns(carS, df) {
    const d = this.dummy;
    const gantryBase = Math.floor((carS - 60) / 320);
    for (let i = 0; i < 2; i++) {
      const s = (gantryBase + i) * 320 + 150;
      const p = roadToWorld(s, 0, 0, this.point || (this.point = {}));
      const hide = inTunnel(s) || onBridge(s);
      const sc = hide ? 0.001 : 1;
      d.position.set(p.x, p.y + 8.4, p.z);
      d.rotation.set(0, p.h, 0);
      d.scale.set(sc, sc, sc);
      d.updateMatrix();
      this.gantries.setMatrixAt(i, d.matrix);
      for (let j = 0; j < 2; j++) {
        const side = j === 0 ? -1 : 1;
        const pp = roadToWorld(s, side * (ROAD_HALF + 0.4), 0, this.point2 || (this.point2 = {}));
        d.position.set(pp.x, pp.y + 4.2, pp.z);
        d.rotation.set(0, pp.h, 0);
        d.scale.set(sc, sc, sc);
        d.updateMatrix();
        this.gantryPoles.setMatrixAt(i * 2 + j, d.matrix);
      }
    }
    this.gantries.instanceMatrix.needsUpdate = true;
    this.gantryPoles.instanceMatrix.needsUpdate = true;

    // Schildtafeln: an der Fahrbahn, relativ zum Auto sichtbar
    for (const sg of this.signMeshes) {
      const s = sg.sOff + Math.floor(carS / 900) * 900;
      const p = roadToWorld(s, ROAD_HALF + 3.6, 0, this.point || (this.point = {}));
      sg.mesh.position.set(p.x, p.y + 3.4, p.z);
      sg.mesh.rotation.y = p.h + Math.PI;
      sg.mesh.visible = !inTunnel(s) && Math.abs(s - carS) < 500;
    }

    // Leitpfosten
    const n = this.delineators.count;
    const base = Math.floor((carS - 40) / (LAMP_STEP / 2));
    for (let i = 0; i < n; i++) {
      const s = (base + i) * (LAMP_STEP / 2) + 12;
      const side = i % 2 === 0 ? -1 : 1;
      const lat = side * (ROAD_HALF + 1.3);
      const p = roadToWorld(s, lat, 0, this.point || (this.point = {}));
      const hide = inTunnel(s) || onBridge(s);
      const sc = hide ? 0.001 : 1;
      d.position.set(p.x, p.y + 0.45, p.z);
      d.rotation.set(0, p.h, 0);
      d.scale.set(sc, sc, sc);
      d.updateMatrix();
      this.delineators.setMatrixAt(i, d.matrix);
      d.position.set(p.x, p.y + 0.78, p.z);
      d.updateMatrix();
      this.reflectors.setMatrixAt(i, d.matrix);
    }
    this.delineators.instanceMatrix.needsUpdate = true;
    this.reflectors.instanceMatrix.needsUpdate = true;
  }
}

// Deterministischer Pseudo-Zufall aus (s, side), damit Gebaeude stabil bleiben
function pseudo(s, side) {
  let x = Math.sin(s * 12.9898 + side * 78.233) * 43758.5453;
  x = x - Math.floor(x);
  return Math.floor(x * 100000);
}

const sampleScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
