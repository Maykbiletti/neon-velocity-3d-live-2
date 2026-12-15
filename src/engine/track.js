import * as THREE from 'three';

const ZONE_EDGE = { 1: 0x00f0ff, 2: 0xff2ec4, 3: 0xffb300 };
const DAY_EDGE_COLOR = new THREE.Color(0xd4dae3);
const ROAD_NIGHT = new THREE.Color(0x0b0716);
const ROAD_DAY = new THREE.Color(0x42474f);
const BAKE_NIGHT = new THREE.Color(0xffb300);
const BAKE_DAY = new THREE.Color(0xb9c0ca);
const MARK_NIGHT = new THREE.Color(0xccd4ff);
const MARK_DAY = new THREE.Color(0xf4f6f9);
const CROSS_NIGHT = new THREE.Color(0x9aa0ad);
const CROSS_DAY = new THREE.Color(0xf2f4f7);

// Sanfte Kurven: Summe aus zwei Sinus-Schwingungen => lang gezogene S-Kurven
export function curveOffset(dist) {
  return Math.sin(dist * 0.0032) * 4.6 + Math.sin(dist * 0.0011 + 2.1) * 3.2;
}

// Ableitung der Kurve => Richtung der Fahrbahn (Yaw für Auto + Kamera)
export function curveYaw(dist) {
  return (Math.cos(dist * 0.0032) * 0.0032 * 4.6 + Math.cos(dist * 0.0011 + 2.1) * 0.0011 * 3.2) * 14;
}

function makeRoadTexture(isDay) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = isDay ? '#3b4047' : '#0a0614';
  g.fillRect(0, 0, 256, 256);
  // Asphalt-Körnung
  for (let i = 0; i < 420; i++) {
    const v = isDay ? 0.04 + Math.random() * 0.09 : 0.02 + Math.random() * 0.05;
    g.fillStyle = 'rgba(255,255,255,' + v.toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 256), Math.floor(Math.random() * 256), 1, 1);
  }
  // Feine Längsrisse
  for (let i = 0; i < 60; i++) {
    g.fillStyle = 'rgba(255,255,255,' + (isDay ? 0.04 : 0.028).toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 256), 0, 1, 256);
  }
  if (!isDay) {
    g.fillStyle = 'rgba(0, 240, 255, 0.04)';
    for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 8);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = 4;
  return tex;
}

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.segmentLength = 50;
    this.count = 44;
    this.total = this.segmentLength * this.count; // 2200
    this.roadHalf = 9;
    this.currentZone = 1;
    this.dayFactor = 0;
    this.dayTarget = 0;

    // Fahrbahn: 44 einzelne Segmente, jedes folgt der Kurve und wickelt für sich
    this.roadMat = new THREE.MeshStandardMaterial({
      map: makeRoadTexture(false),
      color: 0x0b0716,
      metalness: 0.9,
      roughness: 0.28,
      envMapIntensity: 1.35
    });
    this.roadNightTex = this.roadMat.map;
    this.roadDayTex = makeRoadTexture(true);
    this.dayTexOn = false;

    const roadGeo = new THREE.PlaneGeometry(this.roadHalf * 2, this.segmentLength);
    roadGeo.rotateX(-Math.PI / 2);
    this.road = new THREE.InstancedMesh(roadGeo, this.roadMat, this.count);
    this.road.receiveShadow = true;
    this.road.frustumCulled = false;
    this.scene.add(this.road);

    // Neon-Randstreifen (instanziert)
    this.edgeMat = new THREE.MeshStandardMaterial({
      color: ZONE_EDGE[1],
      emissive: ZONE_EDGE[1],
      emissiveIntensity: 1.8
    });
    this.zoneColor = new THREE.Color(ZONE_EDGE[1]);
    const edgeGeo = new THREE.BoxGeometry(0.3, 0.12, this.segmentLength);
    this.edges = new THREE.InstancedMesh(edgeGeo, this.edgeMat, this.count * 2);
    this.edges.frustumCulled = false;

    // Fahrbahnmarkierungen (instanziert)
    this.markerMat = new THREE.MeshStandardMaterial({
      color: 0xccd4ff,
      emissive: 0x5f6cff,
      emissiveIntensity: 0.9
    });
    const markerGeo = new THREE.BoxGeometry(0.14, 0.05, 9);
    this.markers = new THREE.InstancedMesh(markerGeo, this.markerMat, this.count * 4);
    this.markers.frustumCulled = false;

    // Leuchtbaken am Fahrbahnrand (instanziert, pulsieren)
    this.bakeMat = new THREE.MeshStandardMaterial({
      color: 0xffb300,
      emissive: 0xffb300,
      emissiveIntensity: 1.4
    });
    const bakeGeo = new THREE.BoxGeometry(0.22, 0.5, 0.22);
    this.bakes = new THREE.InstancedMesh(bakeGeo, this.bakeMat, this.count * 4);
    this.bakes.frustumCulled = false;

    // Zebrastreifen (Kreuzungen): 4 Kreuzungen, je 6 Streifen
    const crossGeo = new THREE.BoxGeometry(16.5, 0.035, 0.55);
    this.crossMat = new THREE.MeshStandardMaterial({
      color: 0x9aa0ad,
      emissive: 0x9aa0ad,
      emissiveIntensity: 0.25,
      roughness: 0.85
    });
    const crossCount = 4 * 6;
    this.crosses = new THREE.InstancedMesh(crossGeo, this.crossMat, crossCount);
    this.crosses.frustumCulled = false;
    this.crossStarts = [110, 620, 1130, 1640]; // Abstand der Kreuzung vom Spieler
    this.scene.add(this.crosses);

    // Z-Positionen je Segment: [0, -50, -100, ...]
    this.segZ = [];
    for (let i = 0; i < this.count; i++) this.segZ.push(-i * this.segmentLength);

    // Z-Positionen der Kreuzungsstreifen (6 je Kreuzung)
    this.crossZ = [];
    for (let k = 0; k < this.crossStarts.length; k++) {
      for (let j = 0; j < 6; j++) {
        this.crossZ.push(-this.crossStarts[k] + (j - 2.5) * 1.1);
      }
    }

    this.dummy = new THREE.Object3D();
    this.writeTransforms(0);
  }

  getZone(distance) {
    if (distance < 1200) return 1;
    if (distance < 3000) return 2;
    return 3;
  }

  setDay(v) {
    this.dayTarget = v ? 1 : 0;
  }

  // Bewegt die Segmente (+move) und setzt alle Instanz-Matrizen mit Kurvenversatz
  writeTransforms(move, wd) {
    const d = this.dummy;
    for (let i = 0; i < this.count; i++) {
      let z = this.segZ[i] + move;
      if (z > 30) z -= this.total;
      this.segZ[i] = z;
      const off = wd !== undefined ? curveOffset(wd - z) : 0;

      d.position.set(off, -0.08, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.road.setMatrixAt(i, d.matrix);

      for (let s = 0; s < 2; s++) {
        const bx = s === 0 ? -(this.roadHalf - 0.25) : this.roadHalf - 0.25;
        d.position.set(bx + off, 0.06, z);
        d.updateMatrix();
        this.edges.setMatrixAt(i * 2 + s, d.matrix);
      }
      for (let m = 0; m < 4; m++) {
        const mx = m < 2 ? -4.95 : 4.95;
        const mz = z + (m % 2 === 0 ? -12.5 : -37.5);
        d.position.set(mx + (wd !== undefined ? curveOffset(wd - mz) : 0), 0.09, mz);
        d.updateMatrix();
        this.markers.setMatrixAt(i * 4 + m, d.matrix);
      }
      for (let b = 0; b < 4; b++) {
        const bx = b < 2 ? -(this.roadHalf + 0.55) : this.roadHalf + 0.55;
        const bz = z - 18 + b * 12.5;
        d.position.set(bx + (wd !== undefined ? curveOffset(wd - bz) : 0), 0.28, bz);
        d.updateMatrix();
        this.bakes.setMatrixAt(i * 4 + b, d.matrix);
      }
    }

    for (let k = 0; k < this.crossZ.length; k++) {
      let z = this.crossZ[k] + move;
      if (z > 30) z -= this.total;
      this.crossZ[k] = z;
      const off = wd !== undefined ? curveOffset(wd - z) : 0;
      d.position.set(off, 0.02, z);
      d.updateMatrix();
      this.crosses.setMatrixAt(k, d.matrix);
    }

    this.road.instanceMatrix.needsUpdate = true;
    this.edges.instanceMatrix.needsUpdate = true;
    this.markers.instanceMatrix.needsUpdate = true;
    this.bakes.instanceMatrix.needsUpdate = true;
    this.crosses.instanceMatrix.needsUpdate = true;
  }

  update(delta, speed, zone, wd) {
    const move = Math.max(speed, 0) * delta;
    this.writeTransforms(move, wd || 0);

    // Sanfter Tag/Nacht-Übergang der Fahrbahn
    this.dayFactor += (this.dayTarget - this.dayFactor) * Math.min(1, (delta || 0.016) * 1.5);
    const df = this.dayFactor;
    const nightK = 1 - df;

    if (df > 0.5 && !this.dayTexOn) {
      this.roadMat.map = this.roadDayTex;
      this.roadMat.needsUpdate = true;
      this.dayTexOn = true;
    } else if (df <= 0.5 && this.dayTexOn) {
      this.roadMat.map = this.roadNightTex;
      this.roadMat.needsUpdate = true;
      this.dayTexOn = false;
    }

    this.roadMat.color.copy(ROAD_NIGHT).lerp(ROAD_DAY, df);
    const metalTarget = 0.9 + (0.22 - 0.9) * df;
    const roughTarget = 0.28 + (0.85 - 0.28) * df;
    const envTarget = 1.35 + (0.35 - 1.35) * df;
    this.roadMat.metalness += (metalTarget - this.roadMat.metalness) * Math.min(1, delta * 3);
    this.roadMat.roughness += (roughTarget - this.roadMat.roughness) * Math.min(1, delta * 3);
    this.roadMat.envMapIntensity += (envTarget - this.roadMat.envMapIntensity) * Math.min(1, delta * 3);

    const pulse = 1.6 + Math.sin(performance.now() * 0.006) * 0.4;
    this.edgeMat.emissiveIntensity = pulse * (0.12 + nightK * 0.88);
    this.bakeMat.emissiveIntensity = (1.1 + Math.sin(performance.now() * 0.009) * 0.5) * (0.1 + nightK * 0.9);
    this.markerMat.emissiveIntensity = 0.9 * (0.1 + nightK * 0.9);
    this.crossMat.emissiveIntensity = 0.25 + nightK * 0.5;
    this.crossMat.color.copy(CROSS_NIGHT).lerp(CROSS_DAY, df);
    this.crossMat.emissive.copy(CROSS_NIGHT).lerp(CROSS_DAY, df);

    this.edgeMat.color.copy(this.zoneColor).lerp(DAY_EDGE_COLOR, df);
    this.edgeMat.emissive.copy(this.zoneColor).lerp(DAY_EDGE_COLOR, df);
    this.bakeMat.color.copy(BAKE_NIGHT).lerp(BAKE_DAY, df);
    this.bakeMat.emissive.copy(BAKE_NIGHT).lerp(BAKE_DAY, df);
    this.markerMat.color.copy(MARK_NIGHT).lerp(MARK_DAY, df);
    this.markerMat.emissive.copy(MARK_NIGHT).lerp(MARK_DAY, df);

    if (zone !== this.currentZone) this.setZone(zone);
  }

  setZone(zone) {
    this.currentZone = zone;
    const c = ZONE_EDGE[zone];
    this.zoneColor.setHex(c);
  }
}
