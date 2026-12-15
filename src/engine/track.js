import * as THREE from 'three';

const ZONE_EDGE = { 1: 0x00f0ff, 2: 0xff2ec4, 3: 0xffb300 };
const DAY_EDGE_COLOR = new THREE.Color(0xd4dae3);
const ROAD_NIGHT = new THREE.Color(0x0b0716);
const ROAD_DAY = new THREE.Color(0x42474f);
const BAKE_NIGHT = new THREE.Color(0xffb300);
const BAKE_DAY = new THREE.Color(0xb9c0ca);
const MARK_NIGHT = new THREE.Color(0xccd4ff);
const MARK_DAY = new THREE.Color(0xf4f6f9);

function makeRoadTexture(isDay) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = isDay ? '#3b4047' : '#0a0614';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = 'rgba(255,255,255,' + (isDay ? 0.05 : 0.035).toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 256), 0, 1, 256);
  }
  if (!isDay) {
    g.fillStyle = 'rgba(0, 240, 255, 0.045)';
    for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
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
    this.dayFactor = 0;
    this.dayTarget = 0;

    // Reflektierende Fahrbahn mit Asphalt-Textur (nachts nass, tags trocken)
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

  setDay(v) {
    this.dayTarget = v ? 1 : 0;
  }

  update(delta, speed, zone, dayFactor) {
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

    // Sanfter Tag/Nacht-Übergang der Fahrbahn
    if (dayFactor !== undefined) this.dayTarget = dayFactor;
    this.dayFactor += (this.dayTarget - this.dayFactor) * Math.min(1, (delta || 0.016) * 1.5);
    const df = this.dayFactor;
    const nightK = 1 - df;

    // Asphalt-Textur wechseln (dunkel-nass <-> hell-trocken)
    if (df > 0.5 && !this.dayTexOn) {
      this.roadMat.map = this.roadDayTex;
      this.roadMat.needsUpdate = true;
      this.dayTexOn = true;
    } else if (df <= 0.5 && this.dayTexOn) {
      this.roadMat.map = this.roadNightTex;
      this.roadMat.needsUpdate = true;
      this.dayTexOn = false;
    }

    // Asphalt-Eigenschaften: nachts nass + spiegelnd, tags trocken + rau
    this.roadMat.color.copy(ROAD_NIGHT).lerp(ROAD_DAY, df);
    const metalTarget = 0.9 + (0.22 - 0.9) * df;
    const roughTarget = 0.28 + (0.85 - 0.28) * df;
    const envTarget = 1.35 + (0.35 - 1.35) * df;
    this.roadMat.metalness += (metalTarget - this.roadMat.metalness) * Math.min(1, delta * 3);
    this.roadMat.roughness += (roughTarget - this.roadMat.roughness) * Math.min(1, delta * 3);
    this.roadMat.envMapIntensity += (envTarget - this.roadMat.envMapIntensity) * Math.min(1, delta * 3);

    // Pulsierende Randstreifen und Baken (bei Tag neutral und gedimmt)
    const pulse = 1.6 + Math.sin(performance.now() * 0.006) * 0.4;
    this.edgeMat.emissiveIntensity = pulse * (0.12 + nightK * 0.88);
    this.bakeMat.emissiveIntensity = (1.1 + Math.sin(performance.now() * 0.009) * 0.5) * (0.1 + nightK * 0.9);
    this.markerMat.emissiveIntensity = 0.9 * (0.1 + nightK * 0.9);

    // Farben: Neon nachts, neutral weiß/grau tagsüber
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
