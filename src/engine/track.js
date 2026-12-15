import * as THREE from 'three';
import {
  sampleRoad, DRIVE_MIN, DRIVE_MAX, ROAD_HALF,
  SIDEWALK_INNER, SIDEWALK_OUTER
} from './road.js';
import { makeAsphaltTexture, makeConcreteTexture } from './roadTextures.js';

// Fahrbahnbau entlang der generierten Strecke.
// Ein Segment = SEG_LEN Meter. Vorne (an der Kamera) wird recycelt, hinten
// kommen neue Segmente dazu. Alle Bauteile sind InstancedMesh, also wenige Draw Calls.

const SEG_LEN = 6;
const SEG_COUNT = 78;        // 468 m sichtbare Fahrbahn
const AHEAD = 14;            // Segmente voraus ab s=0 reserviert
const HALF_W = ROAD_HALF;    // 13.2 m (beide Richtungen)
const LANE_MARKS = [0.95, 4.3, 7.9, 11.5];   // durchgezogene Begrenzungen + Spurtrenner
const DASH_LANES = [4.3, 7.9];               // gestrichelte Spurtrenner

const NIGHT_ROAD = new THREE.Color(0x8b8f98);
const DAY_ROAD = new THREE.Color(0xffffff);
const NIGHT_MARK = new THREE.Color(0xbfc7d6);
const DAY_MARK = new THREE.Color(0xf4f6f9);
const NIGHT_RAIL = new THREE.Color(0x30343d);
const DAY_RAIL = new THREE.Color(0xaab2bd);

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.head = 0;          // Segmentindex des vordersten Segments (rund, wächst)
    this.wet = 0.35;        // Nassgrad 0..1
    this.dayFactor = 0;
    this.dummy = new THREE.Object3D();
    this.p = { x: 0, y: 0, z: 0, h: 0 };  // Zwischenspeicher

    this.buildMaterials();
    this.buildMeshes();
    this.reset(0);
  }

  buildMaterials() {
    this.asphaltNight = makeAsphaltTexture(true);
    this.asphaltDry = makeAsphaltTexture(false);
    this.asphaltDry.repeat.set(2, 2);
    this.asphaltNight.repeat.set(2, 2);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.asphaltDry,
      color: NIGHT_ROAD.clone(),
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 0.55
    });

    this.markMat = new THREE.MeshStandardMaterial({
      color: NIGHT_MARK.clone(),
      emissive: 0x8a94b0,
      emissiveIntensity: 0.35,
      roughness: 0.5,
      metalness: 0.05
    });

    this.railMat = new THREE.MeshStandardMaterial({
      color: NIGHT_RAIL.clone(),
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 0.8
    });

    this.concreteMat = new THREE.MeshStandardMaterial({
      map: makeConcreteTexture(),
      color: 0x9aa0aa,
      roughness: 0.88,
      metalness: 0.02
    });

    this.shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x555b63,
      roughness: 0.92,
      metalness: 0.02
    });
  }

  buildMeshes() {
    // ---------- Fahrbahn: eine Flaeche pro Segment, 2 Haelften (Fahrbahn + Gegenfahrbahn) ----------
    const roadGeo = new THREE.PlaneGeometry(HALF_W * 2, SEG_LEN, 8, 1);
    roadGeo.rotateX(-Math.PI / 2);
    this.road = new THREE.InstancedMesh(roadGeo, this.roadMat, SEG_COUNT);
    this.road.frustumCulled = false;
    this.road.receiveShadow = true;
    this.scene.add(this.road);

    // ---------- Leitplanken: Pfosten + Holm, innen (Mittelleitplanke) und aussen ----------
    const postGeo = new THREE.BoxGeometry(0.16, 1.0, 0.16);
    const railGeo = new THREE.BoxGeometry(0.1, 0.34, SEG_LEN);
    this.posts = new THREE.InstancedMesh(postGeo, this.railMat, SEG_COUNT * 4);
    this.rails = new THREE.InstancedMesh(railGeo, this.railMat, SEG_COUNT * 4);
    this.posts.frustumCulled = false;
    this.rails.frustumCulled = false;
    this.scene.add(this.posts);
    this.scene.add(this.rails);

    // ---------- Bordsteine / Randstreifen innen und aussen ----------
    const kerbGeo = new THREE.BoxGeometry(0.55, 0.2, SEG_LEN);
    this.kerbs = new THREE.InstancedMesh(kerbGeo, this.concreteMat, SEG_COUNT * 4);
    this.kerbs.frustumCulled = false;
    this.scene.add(this.kerbs);

    // ---------- Gehwege ----------
    const walkW = SIDEWALK_OUTER - SIDEWALK_INNER;
    const walkGeo = new THREE.BoxGeometry(walkW, 0.24, SEG_LEN);
    this.walks = new THREE.InstancedMesh(walkGeo, this.concreteMat, SEG_COUNT * 2);
    this.walks.frustumCulled = false;
    this.walks.receiveShadow = true;
    this.scene.add(this.walks);

    // ---------- Spurtrenner (gestrichelt): 2 Lanes x 2 Striche je Segment ----------
    const dashGeo = new THREE.BoxGeometry(0.15, 0.02, 3.2);
    this.dashes = new THREE.InstancedMesh(dashGeo, this.markMat, SEG_COUNT * 4);
    this.dashes.frustumCulled = false;
    this.scene.add(this.dashes);

    // ---------- Durchgezogene Linien: Randlinien + Mittellinie + Gegenfahrbahn ----------
    const solidGeo = new THREE.BoxGeometry(0.18, 0.02, SEG_LEN);
    this.solids = new THREE.InstancedMesh(solidGeo, this.markMat, SEG_COUNT * 4);
    this.solids.frustumCulled = false;
    this.scene.add(this.solids);

    // ---------- Bankett / geschlossene Boeschung: verbindet Fahrbahn mit dem Boden ----------
    const shoulderGeo = new THREE.PlaneGeometry(30, SEG_LEN);
    shoulderGeo.rotateX(-Math.PI / 2);
    this.shoulders = new THREE.InstancedMesh(shoulderGeo, this.shoulderMat, SEG_COUNT * 2);
    this.shoulders.frustumCulled = false;
    this.scene.add(this.shoulders);
  }

  // Setzt alle Instanzen neu (Bau / Reset)
  reset(sHead) {
    this.head = Math.floor(sHead / SEG_LEN);
    this.writeSegmentRange(this.head - AHEAD, SEG_COUNT);
  }

  // Schreibt Segmente [start, start+count) in die Instanzen
  writeSegmentRange(start, count) {
    const d = this.dummy;
    for (let k = 0; k < count; k++) {
      const sHead = this.head;
      const idx = ((((start + k) % SEG_COUNT) + SEG_COUNT) % SEG_COUNT);
      const s = (sHead + (start + k)) * SEG_LEN;
      this.writeSegment(idx, s);
    }
    this.road.instanceMatrix.needsUpdate = true;
    this.posts.instanceMatrix.needsUpdate = true;
    this.rails.instanceMatrix.needsUpdate = true;
    this.kerbs.instanceMatrix.needsUpdate = true;
    this.walks.instanceMatrix.needsUpdate = true;
    this.dashes.instanceMatrix.needsUpdate = true;
    this.solids.instanceMatrix.needsUpdate = true;
    this.shoulders.instanceMatrix.needsUpdate = true;
  }

  writeSegment(i, s) {
    const d = this.dummy;
    const mid = s + SEG_LEN / 2;
    const r = sampleRoad(mid, sampleScratch);
    const h = r.h;
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    const banking = r.banking;

    // Platzierung eines Punktes auf der Fahrbahn (lateral, height)
    const place = (lat, y, rotY, rotZ) => {
      d.position.set(
        r.x + lat * cosH,
        r.y + y + lat * Math.sin(banking) * 0.5,
        r.z - lat * sinH
      );
      d.rotation.set(0, h, rotZ || 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
    };

    // Fahrbahnsegment: um die Laengsachse geneigt (Banking)
    place(0, 0, 0, -banking);
    this.road.setMatrixAt(i, d.matrix);

    // Leitplanken innen (links der Doppellinie) und aussen (rechts am Rand)
    const railPositions = [
      { lat: -HALF_W + 1.05, side: -1 },
      { lat: HALF_W - 0.55, side: 1 },
      { lat: DRIVE_MIN - 0.35, side: -1 },
      { lat: DRIVE_MAX + 0.35, side: 1 }
    ];
    for (let j = 0; j < 4; j++) {
      const rp = railPositions[j];
      // Holm
      place(rp.lat, 0.62, 0, 0);
      this.rails.setMatrixAt(i * 4 + j, d.matrix);
      // Pfosten in der Mitte des Segments
      place(rp.lat, 0.44 + 0.5, 0, 0);
      this.posts.setMatrixAt(i * 4 + j, d.matrix);
      // Bordstein
      place(rp.lat, 0.02, 0, 0);
      this.kerbs.setMatrixAt(i * 4 + j, d.matrix);
    }

    // Gehwege links und rechts
    const walkCenter = (SIDEWALK_INNER + SIDEWALK_OUTER) / 2;
    place(-walkCenter, 0.08, 0, 0);
    this.walks.setMatrixAt(i * 2, d.matrix);
    place(walkCenter, 0.08, 0, 0);
    this.walks.setMatrixAt(i * 2 + 1, d.matrix);

    // Gestrichelte Spurtrenner: 2 Striche je Segment (Laenge 3.2 bei 6 m -> 50 % Strich)
    const dashZ = SEG_LEN * 0.25;
    for (let l = 0; l < DASH_LANES.length; l++) {
      for (let k = 0; k < 2; k++) {
        const sub = s + k * (SEG_LEN / 2) + SEG_LEN * 0.25;
        const rs = sampleRoad(sub, sampleScratch2);
        const sh = rs.h;
        const lat = DASH_LANES[l];
        d.position.set(rs.x + lat * Math.cos(sh), rs.y + 0.015, rs.z - lat * Math.sin(sh));
        d.rotation.set(0, sh, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.dashes.setMatrixAt(i * 4 + l * 2 + k, d.matrix);
      }
    }

    // Durchgezogene Linien: 2 Randlinien (Fahrbahn + Gegenfahrbahn), 2 Mittellinien
    const solidLats = [-DRIVE_MIN - 0.05, DRIVE_MIN + 0.05, DRIVE_MAX - 0.15, -DRIVE_MAX + 0.15];
    for (let j = 0; j < 4; j++) {
      place(solidLats[j], 0.015, 0, 0);
      this.solids.setMatrixAt(i * 4 + j, d.matrix);
    }

    // Bankett/Boden: schliesst zwischen Fahrbahnrand und Umgebung
    for (let side = 0; side < 2; side++) {
      const lat = side === 0 ? -(HALF_W + 15) : (HALF_W + 15);
      place(lat, -0.22, 0, 0);
      this.shoulders.setMatrixAt(i * 2 + side, d.matrix);
    }
  }

  // Jeden Frame: Fahrbahn nachfuehren, Farben/Tag-Nacht/Wetter anpassen
  update(delta, carS, dayFactor, wet, zone, now) {
    const newHead = Math.floor(carS / SEG_LEN);
    if (newHead !== this.head) {
      const deltaHead = newHead - this.head;
      this.head = newHead;
      // Nur die betroffenen Segmente neu schreiben (vorne recycelt)
      if (deltaHead > 0 && deltaHead < SEG_COUNT) {
        for (let k = 0; k < deltaHead; k++) {
          const segIndex = (newHead - AHEAD + (SEG_COUNT - deltaHead) + k);
          const idx = ((segIndex % SEG_COUNT) + SEG_COUNT) % SEG_COUNT;
          this.writeSegment(idx, segIndex * SEG_LEN);
        }
        this.road.instanceMatrix.needsUpdate = true;
        this.posts.instanceMatrix.needsUpdate = true;
        this.rails.instanceMatrix.needsUpdate = true;
        this.kerbs.instanceMatrix.needsUpdate = true;
        this.walks.instanceMatrix.needsUpdate = true;
        this.dashes.instanceMatrix.needsUpdate = true;
        this.solids.instanceMatrix.needsUpdate = true;
        this.shoulders.instanceMatrix.needsUpdate = true;
      } else {
        this.writeSegmentRange(this.head - AHEAD, SEG_COUNT);
      }
    } else if (this.head < 1) {
      this.writeSegmentRange(this.head - AHEAD, SEG_COUNT);
    }

    // Tag/Nacht und Wetter
    this.dayFactor += ((dayFactor || 0) - this.dayFactor) * Math.min(1, (delta || 0.016) * 2.5);
    const df = this.dayFactor;
    this.wet += ((wet || 0) - this.wet) * Math.min(1, (delta || 0.016) * 0.8);
    const wf = this.wet;

    this.roadMat.color.copy(NIGHT_ROAD).lerp(DAY_ROAD, df);
    // Nass: dunkler und glatter (spiegelnder) – aber gedaempft, sonst brennt
    // die Reflexion der Akzentlichter im Bloom zu einem weissen Fleck aus.
    this.roadMat.color.multiplyScalar(1 - wf * 0.45);
    this.roadMat.roughness = 0.72 - wf * 0.40 - df * 0.1;
    this.roadMat.metalness = 0.05 + wf * 0.20;
    this.roadMat.envMapIntensity = 0.45 + wf * 0.45;
    const tex = wf > 0.45 ? this.asphaltNight : this.asphaltDry;
    if (this.roadMat.map !== tex) {
      this.roadMat.map = tex;
      this.roadMat.needsUpdate = true;
    }

    this.markMat.color.copy(NIGHT_MARK).lerp(DAY_MARK, df);
    this.markMat.emissiveIntensity = 0.32 * (1 - df * 0.8);
    this.railMat.color.copy(NIGHT_RAIL).lerp(DAY_RAIL, df);
    this.railMat.metalness = 0.72 - wf * 0.2;
    this.railMat.roughness = 0.42 - wf * 0.2;
  }
}

const sampleScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
const sampleScratch2 = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
