import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const WORLD_LENGTH = 2200;

const ZONE_THEMES = [
  null,
  { fog: 0x06030f, bg: 0x06030f, accent: 0x00f0ff, intensity: 16 },
  { fog: 0x0c0216, bg: 0x0c0216, accent: 0xff2ec4, intensity: 20 },
  { fog: 0x160309, bg: 0x160309, accent: 0xffb300, intensity: 24 }
];

const BUILDING_COLORS = [0x0f0c22, 0x171233, 0x0d1226];
const SIGN_COLORS = [0x00f0ff, 0xff2ec4, 0xffb300, 0x39ff14, 0x8a2bff, 0xff3b2f];

export class GameScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ZONE_THEMES[1].bg);
    this.scene.fog = new THREE.FogExp2(ZONE_THEMES[1].fog, 0.0022);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 900);
    this.camera.position.set(0, 5.2, 10);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.zone = 1;

    // Beleuchtung
    this.ambient = new THREE.AmbientLight(0x2a2350, 0.7);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0x8a5cff, 1.1);
    this.sun.position.set(30, 60, -80);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -30;
    this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 30;
    this.sun.shadow.camera.bottom = -30;
    this.sun.shadow.camera.far = 220;
    this.scene.add(this.sun);

    // Mit der Welt scrollende Neon-Leuchten
    this.accentLights = [];
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight(0x00f0ff, 16, 130, 2);
      light.position.set(0, 8, i === 0 ? 18 : -170);
      this.scene.add(light);
      this.accentLights.push(light);
    }

    this.skyline = new Skyline(this.scene);
    this.particles = new ExhaustParticles(this.scene);

    this.shakeAmp = 0;
    this.shakeDecay = 2.4;
    this.fov = 70;
    this.baseFov = 70;
    this.speedRatio = 0;

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setZone(zone) {
    if (zone === this.zone) return;
    this.zone = zone;
    const t = ZONE_THEMES[zone];
    this.scene.background.setHex(t.bg);
    this.scene.fog.color.setHex(t.fog);
    for (const light of this.accentLights) {
      light.color.setHex(t.accent);
      light.intensity = t.intensity;
    }
  }

  addShake(amount) {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  idleRotate() {
    const angle = performance.now() * 0.00012;
    this.camera.position.x = Math.sin(angle) * 5.5;
    this.camera.position.y = 4.8;
    this.camera.position.z = 10 + Math.cos(angle) * 1.8;
    this.camera.lookAt(0, 1, -12);
  }

  update(delta, car, boosting) {
    const maxSpeed = car.maxSpeed || 1;
    const ratio = Math.min(1.5, car.speed / maxSpeed);
    this.speedRatio += (ratio - this.speedRatio) * Math.min(1, delta * 4);

    const targetFov = this.baseFov + this.speedRatio * 16 + (boosting ? 10 : 0);
    this.fov += (targetFov - this.fov) * Math.min(1, delta * 6);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();

    const tx = car.group.position.x * 0.45;
    const ty = 5.0 + this.speedRatio * 0.8;
    const tz = 9.5 + this.speedRatio * 1.6;

    let ox = 0;
    let oy = 0;
    if (this.shakeAmp > 0.002) {
      ox = (Math.random() - 0.5) * this.shakeAmp;
      oy = (Math.random() - 0.5) * this.shakeAmp * 0.6;
      this.shakeAmp *= Math.exp(-this.shakeDecay * delta);
    }

    const k = Math.min(1, delta * 6);
    this.camera.position.x += (tx + ox - this.camera.position.x) * k;
    this.camera.position.y += (ty + oy - this.camera.position.y) * k;
    this.camera.position.z += (tz - this.camera.position.z) * k;
    this.camera.lookAt(car.group.position.x * 0.6, 1.4, -14);

    const move = Math.max(car.speed, 0) * delta;
    for (const light of this.accentLights) {
      light.position.z += move;
      if (light.position.z > 40) light.position.z -= WORLD_LENGTH;
    }

    this.skyline.update(move);
    this.particles.update(delta, car, boosting, car.drifting);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

class Skyline {
  constructor(scene) {
    this.scene = scene;
    this.total = 1680;
    this.gap = 40;
    this.count = Math.floor(this.total / this.gap);
    this.buildings = [];

    for (let i = 0; i < this.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const z = -i * this.gap;
      this.buildings.push(this.createBuilding(side, z, i));
    }
  }

  createBuilding(side, z, seed) {
    const group = new THREE.Group();

    const h = 18 + ((seed * 37) % 60);
    const w = 12 + ((seed * 13) % 14);
    const d = 12 + ((seed * 7) % 14);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: BUILDING_COLORS[seed % BUILDING_COLORS.length],
        metalness: 0.55,
        roughness: 0.55
      })
    );
    body.position.y = h / 2;
    group.add(body);

    // Leuchtendes Fenster-Gitter
    const winColor = SIGN_COLORS[seed % SIGN_COLORS.length];
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.98, h * 0.98, d * 0.98),
      new THREE.MeshBasicMaterial({
        color: winColor,
        wireframe: true,
        transparent: true,
        opacity: 0.3
      })
    );
    win.position.y = h / 2;
    group.add(win);

    // Neon-Schild zur Straße
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(7, 2.2, 0.2),
      new THREE.MeshStandardMaterial({
        color: winColor,
        emissive: winColor,
        emissiveIntensity: 1.6
      })
    );
    sign.position.set(0, h * 0.6, side > 0 ? d / 2 + 0.15 : -d / 2 - 0.15);
    group.add(sign);

    // Blinklicht auf dem Dach
    const light = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f })
    );
    light.position.set(0, h + 0.4, 0);
    group.add(light);

    group.position.set(side * (28 + ((seed * 17) % 42)), 0, z);
    this.scene.add(group);

    return { group, body, win, sign, light, baseW: w, baseH: h, baseD: d };
  }

  update(move) {
    if (move <= 0) return;
    for (const b of this.buildings) {
      b.group.position.z += move;
      if (b.group.position.z > 40) {
        b.group.position.z -= this.total;
        this.reroll(b);
      }
    }
  }

  reroll(b) {
    const h = 18 + Math.floor(Math.random() * 60);
    const w = 12 + Math.floor(Math.random() * 14);
    const d = 12 + Math.floor(Math.random() * 14);
    const sx = w / b.baseW;
    const sy = h / b.baseH;
    const sz = d / b.baseD;

    b.body.scale.set(sx, sy, sz);
    b.win.scale.set(sx, sy, sz);
    b.body.position.y = h / 2;
    b.win.position.y = h / 2;
    b.sign.position.y = h * 0.6;
    b.sign.scale.x = Math.min(w * 0.5, 7) / 7;
    b.light.position.y = h + 0.4;

    const color = SIGN_COLORS[Math.floor(Math.random() * SIGN_COLORS.length)];
    b.sign.material.color.setHex(color);
    b.sign.material.emissive.setHex(color);
    b.win.material.color.setHex(color);
  }
}

class ExhaustParticles {
  constructor(scene) {
    this.count = 160;
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.count * 3);
    this.velocities = [];
    this.lifes = new Float32Array(this.count);
    this.maxLife = 0.65;
    this.cursor = 0;

    for (let i = 0; i < this.count; i++) {
      this.positions[i * 3] = 0;
      this.positions[i * 3 + 1] = -10;
      this.positions[i * 3 + 2] = 0;
      this.velocities.push({ x: 0, y: 0, z: 0 });
      this.lifes[i] = 0;
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = new THREE.PointsMaterial({
      color: 0xff4a1f,
      size: 0.45,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(delta, car, boosting, drifting) {
    const rear = car.rearPosition();
    const emitRate = (boosting ? 100 : drifting ? 70 : 35);
    const emissions = Math.max(1, Math.round(emitRate * delta));

    for (let e = 0; e < emissions; e++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      this.lifes[i] = this.maxLife;
      this.positions[i * 3] = rear.x + (Math.random() - 0.5) * 0.6;
      this.positions[i * 3 + 1] = rear.y + (Math.random() - 0.5) * 0.15;
      this.positions[i * 3 + 2] = rear.z;
      this.velocities[i] = {
        x: (Math.random() - 0.5) * 1.4,
        y: 0.5 + Math.random() * 0.9,
        z: car.speed + (boosting ? 20 : drifting ? 9 : 5) + Math.random() * 4
      };
    }

    for (let i = 0; i < this.count; i++) {
      if (this.lifes[i] <= 0) continue;
      this.lifes[i] -= delta;
      const v = this.velocities[i];
      this.positions[i * 3] += v.x * delta;
      this.positions[i * 3 + 1] += v.y * delta;
      this.positions[i * 3 + 2] += v.z * delta;
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.material.size = boosting ? 0.7 : 0.45;
  }
}
