import * as THREE from 'three';

const ZONE_EDGE = {
  1: 0x00f0ff,
  2: 0xff2ec4,
  3: 0xffb300
};

export class Track {
  constructor(scene) {
    this.scene = scene;
    this.segmentLength = 50;
    this.count = 44;
    this.total = this.segmentLength * this.count;
    this.roadHalf = 9;
    this.currentZone = 1;

    // Reflektierende Fahrbahn (eine lange Plane, scrollt mit der Welt)
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0x0b0716,
      metalness: 0.85,
      roughness: 0.32
    });
    const roadGeo = new THREE.PlaneGeometry(this.roadHalf * 2, this.total);
    this.road = new THREE.Mesh(roadGeo, this.roadMat);
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, -0.08, -this.total / 2);
    this.road.receiveShadow = true;
    this.road.frustumCulled = false;
    this.scene.add(this.road);

    // Neon-Randstreifen (instanziert)
    this.edgeMat = new THREE.MeshStandardMaterial({
      color: ZONE_EDGE[1],
      emissive: ZONE_EDGE[1],
      emissiveIntensity: 1.8
    });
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
    }

    this.edges.instanceMatrix.needsUpdate = true;
    this.markers.instanceMatrix.needsUpdate = true;
    this.scene.add(this.edges);
    this.scene.add(this.markers);
  }

  getZone(distance) {
    if (distance < 1200) return 1;
    if (distance < 3000) return 2;
    return 3;
  }

  update(delta, speed, zone) {
    const move = Math.max(speed, 0) * delta;
    if (move <= 0) return;

    this.road.position.z += move;
    this.edges.position.z += move;
    this.markers.position.z += move;

    if (this.road.position.z > 30) {
      this.road.position.z -= this.total;
      this.edges.position.z -= this.total;
      this.markers.position.z -= this.total;
    }

    if (zone !== this.currentZone) this.setZone(zone);
  }

  setZone(zone) {
    this.currentZone = zone;
    const c = ZONE_EDGE[zone];
    this.edgeMat.color.setHex(c);
    this.edgeMat.emissive.setHex(c);
  }
}
