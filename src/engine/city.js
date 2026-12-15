import * as THREE from 'three';
import { curveOffset } from './track.js';

// Städtisches Straßenmobiliar, das der Fahrbahn-Kurve folgt:
// Fußwege, Querstraßen (Kreuzungen), Bäume, Ampeln, Menschen, Leuchtschilder.
export class CityProps {
  constructor(scene) {
    this.scene = scene;
    this.total = 2200;
    this.segmentLength = 50;
    this.count = 44;
    this.roadHalf = 9;
    this.dummy = new THREE.Object3D();

    this.buildSidewalks();
    this.buildCrossroads();
    this.buildTrees();
    this.buildTrafficLights();
    this.buildPedestrians();
    this.buildSigns();
  }

  // z-Position in den Bereich [-total, 40] bringen und Kurvenversatz holen
  wrapZ(z) {
    while (z > 30) z -= this.total;
    return z;
  }

  buildSidewalks() {
    // Fußweg-Platten links und rechts, je 44 Segmente
    const geo = new THREE.BoxGeometry(1.7, 0.14, this.segmentLength);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2a2a38,
      roughness: 0.9,
      metalness: 0.05
    });
    this.sidewalks = new THREE.InstancedMesh(geo, mat, this.count * 2);
    this.sidewalks.frustumCulled = false;
    this.scene.add(this.sidewalks);

    this.sidewalkZ = [];
    for (let i = 0; i < this.count; i++) {
      this.sidewalkZ.push(-i * this.segmentLength);
    }
  }

  buildCrossroads() {
    // Querstraßen an den Kreuzungen (unter den Zebrastreifen)
    const crossStarts = [110, 620, 1130, 1640];
    const geo = new THREE.BoxGeometry(26, 0.045, 15);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x1c1c26,
      roughness: 0.95,
      metalness: 0.05
    });
    this.crossroads = new THREE.InstancedMesh(geo, mat, crossStarts.length);
    this.crossroads.frustumCulled = false;
    this.scene.add(this.crossroads);

    this.crossroadZ = crossStarts.map((z) => -z);
  }

  buildTrees() {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3a26, roughness: 0.95 });
    const crownGeo = new THREE.SphereGeometry(1.25, 7, 6);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x1f5c2f, roughness: 0.95, metalness: 0 });

    this.treeCount = 26;
    this.trees = new THREE.InstancedMesh(trunkGeo, trunkMat, this.treeCount);
    this.treeCrowns = new THREE.InstancedMesh(crownGeo, crownMat, this.treeCount);
    this.trees.frustumCulled = false;
    this.treeCrowns.frustumCulled = false;
    this.scene.add(this.trees);
    this.scene.add(this.treeCrowns);

    this.treeZ = [];
    this.treeX = [];
    for (let i = 0; i < this.treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -((i * 83 + 37) % this.total);
      this.treeZ.push(z);
      this.treeX.push(side * (this.roadHalf + 3.2 + ((i * 13) % 6) / 2));
    }
  }

  buildTrafficLights() {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 4.6, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x22222e, metalness: 0.7, roughness: 0.45 });
    const boxGeo = new THREE.BoxGeometry(0.42, 0.34, 0.28);
    this.redMat = new THREE.MeshStandardMaterial({ color: 0x220005, emissive: 0xff2020, emissiveIntensity: 1.6 });
    this.greenMat = new THREE.MeshStandardMaterial({ color: 0x00220a, emissive: 0x2eff6e, emissiveIntensity: 1.6 });

    // 4 Kreuzungen, 2 Masten je Kreuzung => 8 Pole, 8 rote + 8 grüne Kästen
    const n = 8;
    this.lightPoles = new THREE.InstancedMesh(poleGeo, poleMat, n);
    this.lightReds = new THREE.InstancedMesh(boxGeo, this.redMat, n);
    this.lightGreens = new THREE.InstancedMesh(boxGeo, this.greenMat, n);
    this.lightPoles.frustumCulled = false;
    this.lightReds.frustumCulled = false;
    this.lightGreens.frustumCulled = false;
    this.scene.add(this.lightPoles);
    this.scene.add(this.lightReds);
    this.scene.add(this.lightGreens);

    this.lightZ = [];
    this.lightX = [];
    for (let k = 0; k < 4; k++) {
      const z = -[110, 620, 1130, 1640][k];
      for (const side of [-1, 1]) {
        this.lightZ.push(z + (side === -1 ? -6 : 6));
        this.lightX.push(side * (this.roadHalf + 1.1));
      }
    }
  }

  buildPedestrians() {
    const bodyGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.25, 6);
    const headGeo = new THREE.SphereGeometry(0.16, 6, 5);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x777788, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd8b08a, roughness: 0.8 });

    this.pedCount = 14;
    this.peds = new THREE.InstancedMesh(bodyGeo, bodyMat, this.pedCount);
    this.pedHeads = new THREE.InstancedMesh(headGeo, headMat, this.pedCount);
    this.peds.frustumCulled = false;
    this.pedHeads.frustumCulled = false;
    this.scene.add(this.peds);
    this.scene.add(this.pedHeads);

    // Kleiderfarben für Abwechslung
    const colors = [0x3a6ea5, 0xb83a4a, 0x3a7d44, 0x8a6db8, 0xc98a2e, 0x555577, 0x2e8a8a, 0xa53a6e];
    const col = new THREE.Color();
    for (let i = 0; i < this.pedCount; i++) {
      col.setHex(colors[i % colors.length]);
      this.peds.setColorAt(i, col);
    }
    this.peds.instanceColor.needsUpdate = true;

    this.pedZ = [];
    this.pedX = [];
    for (let i = 0; i < this.pedCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.pedZ.push(-((i * 139 + 61) % this.total));
      this.pedX.push(side * (this.roadHalf + 0.85 + ((i * 7) % 8) / 10));
    }
  }

  buildSigns() {
    // Leuchtende Werbeschilder an den Fußwegen (2 je 200 m)
    const texts = ['NEON', 'VELOCITY', 'CLUB 77', 'VOLT', 'KAIJU', 'NIGHT', 'CYBER', 'ZONE'];
    const colors = [0x00f0ff, 0xff2ec4, 0xffb300, 0x39ff14, 0xc77dff, 0xff6e3a, 0x4de6ff, 0xffd27a];

    this.signs = [];
    this.signZ = [];
    this.signX = [];
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -((i * 137 + 29) % this.total);
      const tex = this.makeSignTexture(texts[i % texts.length], colors[i % colors.length]);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 3.2), mat);
      mesh.position.set(side * (this.roadHalf + 2.2), 4.2, z);
      mesh.rotation.y = side > 0 ? Math.PI : 0;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.signs.push({ mesh, tex });
      this.signZ.push(z);
      this.signX.push(side * (this.roadHalf + 2.2));
    }
  }

  makeSignTexture(text, color) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(4, 3, 14, 0.72)';
    g.fillRect(0, 0, 256, 128);
    const hex = '#' + color.toString(16).padStart(6, '0');
    g.strokeStyle = hex;
    g.lineWidth = 7;
    g.strokeRect(5, 5, 246, 118);
    g.fillStyle = hex;
    g.font = '900 52px "Orbitron", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 62);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.font = '700 18px "Orbitron", Arial, sans-serif';
    g.fillText('24/7', 128, 100);
    return new THREE.CanvasTexture(c);
  }

  update(delta, move, wd, dayFactor) {
    const df = dayFactor || 0;
    const d = this.dummy;

    // Fußwege
    for (let i = 0; i < this.count; i++) {
      const z = this.wrapZ(this.sidewalkZ[i] + move);
      this.sidewalkZ[i] = z;
      const off = curveOffset(wd - z);
      for (const side of [-1, 1]) {
        const idx = i * 2 + (side === -1 ? 0 : 1);
        const x = side * (this.roadHalf + 0.85);
        d.position.set(x + off, 0.07, z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.sidewalks.setMatrixAt(idx, d.matrix);
      }
    }
    this.sidewalks.instanceMatrix.needsUpdate = true;

    // Querstraßen
    for (let k = 0; k < this.crossroadZ.length; k++) {
      const z = this.wrapZ(this.crossroadZ[k] + move);
      this.crossroadZ[k] = z;
      const off = curveOffset(wd - z);
      d.position.set(off, -0.045, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.crossroads.setMatrixAt(k, d.matrix);
    }
    this.crossroads.instanceMatrix.needsUpdate = true;

    // Bäume
    for (let i = 0; i < this.treeCount; i++) {
      const z = this.wrapZ(this.treeZ[i] + move);
      this.treeZ[i] = z;
      const off = curveOffset(wd - z);
      const x = this.treeX[i];
      d.position.set(x + off, 1.2, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.trees.setMatrixAt(i, d.matrix);
      d.position.set(x + off, 3.05, z);
      d.updateMatrix();
      this.treeCrowns.setMatrixAt(i, d.matrix);
    }
    this.trees.instanceMatrix.needsUpdate = true;
    this.treeCrowns.instanceMatrix.needsUpdate = true;

    // Ampeln: Farbe wechselt (Phase je Mast versetzt)
    const phase = Math.floor(performance.now() / 3000) % 2;
    for (let i = 0; i < this.lightZ.length; i++) {
      const z = this.wrapZ(this.lightZ[i] + move);
      this.lightZ[i] = z;
      const off = curveOffset(wd - z);
      const x = this.lightX[i];
      const dir = x > 0 ? 1 : -1;

      d.position.set(x + off, 2.3, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.lightPoles.setMatrixAt(i, d.matrix);

      const boxZ = z + dir * 0.35;
      d.position.set(x + off, 3.9, boxZ);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      this.lightReds.setMatrixAt(i, d.matrix);
      d.position.set(x + off, 3.35, boxZ);
      d.updateMatrix();
      this.lightGreens.setMatrixAt(i, d.matrix);
    }
    this.lightPoles.instanceMatrix.needsUpdate = true;
    this.lightReds.instanceMatrix.needsUpdate = true;
    this.lightGreens.instanceMatrix.needsUpdate = true;

    const redOn = phase === 0;
    this.redMat.emissiveIntensity = (redOn ? 2.2 : 0.25) * (1 - df * 0.7);
    this.greenMat.emissiveIntensity = (redOn ? 0.25 : 2.2) * (1 - df * 0.7);

    // Menschen: leichtes Wippen + Schrittschlurfen
    const t = performance.now() * 0.001;
    for (let i = 0; i < this.pedCount; i++) {
      const z = this.wrapZ(this.pedZ[i] + move);
      this.pedZ[i] = z;
      const off = curveOffset(wd - z);
      const x = this.pedX[i] + Math.sin(t * 1.4 + i * 2.1) * 0.22;
      d.position.set(x + off, 0.63, z);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.peds.setMatrixAt(i, d.matrix);
      d.position.set(x + off, 1.42, z);
      d.updateMatrix();
      this.pedHeads.setMatrixAt(i, d.matrix);
    }
    this.peds.instanceMatrix.needsUpdate = true;
    this.pedHeads.instanceMatrix.needsUpdate = true;

    // Werbeschilder: folgen der Kurve, nachts heller
    for (let i = 0; i < this.signs.length; i++) {
      const z = this.wrapZ(this.signZ[i] + move);
      this.signZ[i] = z;
      const off = curveOffset(wd - z);
      const s = this.signs[i];
      s.mesh.position.set(this.signX[i] + off, 4.2, z);
      s.mesh.material.opacity = 0.55 + (1 - df) * 0.4;
    }
  }
}
