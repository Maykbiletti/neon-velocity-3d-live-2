import * as THREE from 'three';

const ZONE_EDGE = { 1: 0x00f0ff, 2: 0xff2ec4, 3: 0xffb300 };

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0614';
  g.fillRect(0, 0, 256, 256);
  // Asphalt-Koernung
  for (let i = 0; i < 130; i++) {
    g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.04).toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 256), 0, 1, 256);
  }
  // Fahrbahnplatten-Quernahte
  g.fillStyle = 'rgba(0, 0, 0, 0.45)';
  for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 2);
  // Nasse Neon-Reflexzonen
  g.fillStyle = 'rgba(0, 240, 255, 0.05)';
  for (let y = 0; y < 256; y += 64) g.fillRect(0, y + 8, 256, 8);
  // Gestrichelte Mittellinie
  g.fillStyle = 'rgba(170, 205, 255, 0.55)';
  for (let y = 0; y < 256; y += 32) g.fillRect(125, y, 6, 18);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  return tex;
}

// Neon-Spurpfeile: leuchten nachts, scrollen mit der Fahrbahn (44 Wiederholungen = alle 50 m)
function makeArrowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(0, 240, 255, 0.9)';
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const cx of [58, 198]) {
    g.beginPath();
    g.moveTo(cx - 24, 128 + 22);
    g.lineTo(cx, 128 - 20);
    g.lineTo(cx + 24, 128 + 22);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 44);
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

    // Reflektierende Fahrbahn mit Asphalt-Textur
    this.roadMat = new THREE.MeshStandardMaterial({
      map: makeRoadTexture(),
      color: 0x0b0716,
      metalness: 0.9,
      roughness: 0.28,
      envMapIntensity: 1.35
    });
    const roadGeo = new THREE.PlaneGeometry(this.roadHalf * 2, this.total);
    this.road = new THREE.Mesh(roadGeo, this.roadMat);
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, -0.08, -this.total / 2);
    this.road.receiveShadow = true;
    this.road.frustumCulled = false;
    this.scene.add(this.road);

    // Neon-Spurpfeile (transparente Ebene knapp ueber dem Asphalt)
    this.arrowMat = new THREE.MeshBasicMaterial({
      map: makeArrowTexture(),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      toneMapped: false
    });
    this.arrows = new THREE.Mesh(roadGeo, this.arrowMat);
    this.arrows.rotation.x = -Math.PI / 2;
    this.arrows.position.set(0, -0.045, -this.total / 2);
    this.arrows.frustumCulled = false;
    this.scene.add(this.arrows);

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

    // Leuchtbaken am Fahrbahnrand (instanziert, pulsieren)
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
      this.arrows.position.z += move;
      this.edges.position.z += move;
      this.markers.position.z += move;
      this.bakes.position.z += move;

      if (this.road.position.z > 30) {
        this.road.position.z -= this.total;
        this.arrows.position.z -= this.total;
        this.edges.position.z -= this.total;
        this.markers.position.z -= this.total;
        this.bakes.position.z -= this.total;
      }
    }

    // Pulsierende Randstreifen und Baken (bei Tag gedimmt)
    const dayK = this.day ? 0.3 : 1;
    const pulse = 1.6 + Math.sin(performance.now() * 0.006) * 0.4;
    this.edgeMat.emissiveIntensity = pulse * dayK;
    this.bakeMat.emissiveIntensity = (1.1 + Math.sin(performance.now() * 0.009) * 0.5) * dayK;
    this.markerMat.emissiveIntensity = 0.9 * dayK;
    this.arrowMat.opacity += ((this.day ? 0.18 : 0.65) - this.arrowMat.opacity) * Math.min(1, (delta || 0.016) * 3);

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
