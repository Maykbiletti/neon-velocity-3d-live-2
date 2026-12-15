import * as THREE from 'three';

const ZONE_EDGE = { 1: 0x00f0ff, 2: 0xff2ec4, 3: 0xffb300 };

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0712';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = 16 + Math.random() * 30;
    g.fillStyle = 'rgba(' + v + ',' + v + ',' + Math.round(v * 1.15) + ',' + (0.05 + Math.random() * 0.09).toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 512), Math.floor(Math.random() * 512), 1 + Math.floor(Math.random() * 2), 1 + Math.floor(Math.random() * 2));
  }
  for (let i = 0; i < 6; i++) {
    const x = 50 + i * 78 + Math.random() * 26;
    g.fillStyle = 'rgba(2,2,8,0.55)';
    g.fillRect(Math.floor(x), 0, 12 + Math.floor(Math.random() * 8), 512);
    g.fillStyle = 'rgba(24,28,46,0.3)';
    g.fillRect(Math.floor(x) + 15, 0, 4, 512);
  }
  for (let i = 0; i < 46; i++) {
    g.fillStyle = 'rgba(130,190,255,' + (0.02 + Math.random() * 0.05).toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 512), Math.floor(Math.random() * 512), 2 + Math.floor(Math.random() * 3), 26 + Math.floor(Math.random() * 70));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.anisotropy = 4;
  return tex;
}

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.segmentLength = 50;
    this.count = 44;
    this.total = this.segmentLength * this.count;
    this.roadHalf = 9;
    this.currentZone = 1;
    this.day = false;

    this.roadTex = makeRoadTexture();

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      color: 0x0b0716,
      metalness: 0.85,
      roughness: 0.16,
      envMapIntensity: 2.6
    });
    const roadGeo = new THREE.PlaneGeometry(this.roadHalf * 2, this.total);
    this.road = new THREE.Mesh(roadGeo, this.roadMat);
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, -0.08, -this.total / 2);
    this.road.receiveShadow = true;
    this.road.frustumCulled = false;
    this.scene.add(this.road);

    this.edgeMat = new THREE.MeshStandardMaterial({
      color: ZONE_EDGE[1],
      emissive: ZONE_EDGE[1],
      emissiveIntensity: 1.8
    });
    const edgeGeo = new THREE.BoxGeometry(0.3, 0.12, this.segmentLength);
    this.edges = new THREE.InstancedMesh(edgeGeo, this.edgeMat, this.count * 2);
    this.edges.frustumCulled = false;

    this.markerMat = new THREE.MeshStandardMaterial({
      color: 0xccd4ff,
      emissive: 0x5f6cff,
      emissiveIntensity: 0.9
    });
    const markerGeo = new THREE.BoxGeometry(0.14, 0.05, 9);
    this.markers = new THREE.InstancedMesh(markerGeo, this.markerMat, this.count * 4);
    this.markers.frustumCulled = false;

    this.bakeMat = new THREE.MeshStandardMaterial({
      color: 0xffb300,
      emissive: 0xffb300,
      emissiveIntensity: 1.4
    });
    const bakeGeo = new THREE.BoxGeometry(0.22, 0.5, 0.22);
    this.bakes = new THREE.InstancedMesh(bakeGeo, this.bakeMat, this.count * 4);
    this.bakes.frustumCulled = false;

    const dummy = new THREE.Object3D();

    for (let i = 0; i < this.count; i++) {
      const cz = 25 - i * this.segmentLength;
      for (let s = 0; s < 2; s++) {
        dummy.position.set(s === 0 ? -(this.roadHalf - 0.25) : this.roadHalf - 0.25, 0.06, cz);
        dummy.updateMatrix();
        this.edges.setMatrixAt(i * 2 + s, dummy.matrix);
      }
      for (let m = 0; m < 4; m++) {
        dummy.position.set(m < 2 ? -4.95 : 4.95, 0.09, cz + (m % 2 === 0 ? -12.5 : -37.5));
        dummy.updateMatrix();
        this.markers.setMatrixAt(i * 4 + m, dummy.matrix);
      }
      for (let b = 0; b < 4; b++) {
        const bx = b < 2 ? -(this.roadHalf + 0.55) : this.roadHalf + 0.55;
        dummy.position.set(bx, 0.28, cz - 18 + b * 12.5);
        dummy.updateMatrix();
        this.bakes.setMatrixAt(i * 4 + b, dummy.matrix);
      }
    }

    this.edges.instanceMatrix.needsUpdate = true;
    this.markers.instanceMatrix.needsUpdate = true;
    this.bakes.instanceMatrix.needsUpdate = true;
    this.scene.add(this.edges);
    this.scene.add(this.markers);
    this.scene.add(this.bakes);
  }

  getZone(distance) {
    if (distance < 1200) return 1;
    if (distance < 3000) return 2;
    return 3;
  }

  update(delta, speed, zone) {
    const move = Math.max(speed, 0) * delta;
    if (move > 0) {
      this.road.position.z += move;
      this.edges.position.z += move;
      this.markers.position.z += move;
      this.bakes.position.z += move;

      if (this.road.position.z > 30) {
        this.road.position.z -= this.total;
        this.edges.position.z -= this.total;
        this.markers.position.z -= this.total;
        this.bakes.position.z -= this.total;
      }
    }

    const dayK = this.day ? 0.3 : 1;
    const pulse = 1.6 + Math.sin(performance.now() * 0.006) * 0.4;
    this.edgeMat.emissiveIntensity = pulse * dayK;
    this.bakeMat.emissiveIntensity = (1.1 + Math.sin(performance.now() * 0.009) * 0.5) * dayK;
    this.markerMat.emissiveIntensity = 0.9 * dayK;

    const k = Math.min(1, delta * 2);
    this.roadMat.roughness += ((this.day ? 0.4 : 0.16) - this.roadMat.roughness) * k;
    this.roadMat.envMapIntensity += ((this.day ? 0.9 : 2.6) - this.roadMat.envMapIntensity) * k;

    if (zone !== this.currentZone) this.setZone(zone);
  }

  setZone(zone) {
    this.currentZone = zone;
    const c = ZONE_EDGE[zone];
    this.edgeMat.color.setHex(c);
    this.edgeMat.emissive.setHex(c);
  }

  setDay(v) {
    this.day = !!v;
  }
}
