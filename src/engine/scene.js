import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const WORLD_LENGTH = 2200;

const ZONE_THEMES = [
  null,
  { fog: 0x06030f, bg: 0x06030f, accent: 0x00f0ff, accent2: 0x8a2bff, intensity: 18 },
  { fog: 0x0c0216, bg: 0x0c0216, accent: 0xff2ec4, accent2: 0xffb300, intensity: 22 },
  { fog: 0x180308, bg: 0x180308, accent: 0xffb300, accent2: 0xff2ec4, intensity: 26 }
];

const BUILDING_COLORS = [0x141129, 0x1b1540, 0x101530];
const WINDOW_COLORS = [0x9fe8ff, 0xffc9ee, 0xffe9a8, 0xc9b8ff, 0xa4ffb8];

function makeWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#04020a';
  g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 12; j++) {
      if (Math.random() < 0.6) {
        g.globalAlpha = 0.35 + Math.random() * 0.65;
        g.fillStyle = WINDOW_COLORS[(Math.random() * WINDOW_COLORS.length) | 0];
        g.fillRect(3 + i * 15, 3 + j * 10, 10, 6);
      }
    }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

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
    this.renderer.toneMappingExposure = 1.2;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(ZONE_THEMES[1].bg);
    this.scene.fog = new THREE.FogExp2(ZONE_THEMES[1].fog, 0.0021);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 900);
    this.camera.position.set(0, 5.2, 10);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Nachbearbeitung: Bloom für echten Neon-Glow
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.85, 0.55, 0.12
    );
    this.composer.addPass(this.bloom);

    this.zone = 1;

    this.ambient = new THREE.AmbientLight(0x2a2350, 0.8);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0x8a5cff, 1.2);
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
      const light = new THREE.PointLight(0x00f0ff, ZONE_THEMES[1].intensity, 140, 2);
      light.position.set(0, 8, i === 0 ? 18 : -170);
      this.scene.add(light);
      this.accentLights.push(light);
    }

    this.skyline = new Skyline(this.scene);
    this.particles = new ExhaustParticles(this.scene);
    this.stars = this.createStars();

    this.shakeAmp = 0;
    this.shakeDecay = 2.4;
    this.fov = 70;
    this.baseFov = 70;
    this.speedRatio = 0;

    window.addEventListener('resize', () => this.resize());
  }

  createStars() {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(400 * 3);
    for (let i = 0; i < 400; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 520;
      pos[i * 3 + 1] = 40 + Math.random() * 170;
      pos[i * 3 + 2] = -Math.random() * WORLD_LENGTH;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x9fd8ff,
        size: 0.5,
        transparent: true,
        opacity: 0.7,
        sizeAttenuation: true
      })
    );
    stars.frustumCulled = false;
    this.scene.add(stars);
    return stars;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  setZone(zone) {
    if (zone === this.zone) return;
    this.zone = zone;
    const t = ZONE_THEMES[zone];
    this.scene.background.setHex(t.bg);
    this.scene.fog.color.setHex(t.fog);
    for (let i = 0; i < this.accentLights.length; i++) {
      this.accentLights[i].color.setHex(i === 0 ? t.accent : t.accent2);
      this.accentLights[i].intensity = t.intensity;
    }
  }

  addShake(amount) {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  idleRotate() {
    const t = performance.now() * 0.00012;
    this.camera.position.x = Math.sin(t) * 5.5;
    this.camera.position.y = 4.8 + Math.sin(t * 1.7) * 0.4;
    this.camera.position.z = 10 + Math.cos(t) * 1.8;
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

    this.stars.position.z += move * 0.25;
    if (this.stars.position.z > 40) this.stars.position.z -= WORLD_LENGTH;

    this.skyline.update(delta, move);
    this.particles.update(delta, car, boosting, car.drifting);
  }

  render() {
    this.composer.render();
  }
}

class Skyline {
  constructor(scene) {
    this.scene = scene;
    this.total = 1680;
    this.gap = 40;
    this.count = Math.floor(this.total / this.gap);
    this.buildings = [];
    this.windowTex = makeWindowTexture();

    for (let i = 0; i < this.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const z = -i * this.gap;
      this.buildings.push(this.createBuilding(side, z, i));
    }
  }

  createBuilding(side, z, seed) {
    const group = new THREE.Group();

    const h = 20 + ((seed * 37) % 62);
    const w = 12 + ((seed * 13) % 14);
    const d = 12 + ((seed * 7) % 14);

    const tex = this.windowTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(w / 8)), Math.max(1, Math.round(h / 10)));

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: BUILDING_COLORS[seed % BUILDING_COLORS.length],
        emissive: 0x9fb8ff,
        emissiveMap: tex,
        emissiveIntensity: 0.85,
        metalness: 0.4,
        roughness: 0.6
      })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Neon-Schild an der Straßenseite
    const winColor = WINDOW_COLORS[seed % WINDOW_COLORS.length];
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(7, 2.2, 0.2),
      new THREE.MeshStandardMaterial({
        color: 0x0a0a14,
        emissive: winColor,
        emissiveIntensity: 1.7
      })
    );
    sign.position.set(side > 0 ? -d / 2 - 0.2 : d / 2 + 0.2, h * 0.62, 0);
    group.add(sign);

    // Holografisches Werbepaneel (zur Straße gedreht)
    const holo = new THREE.Mesh(
      new THREE.PlaneGeometry(4 + ((seed * 11) % 40) / 10, 1.5 + ((seed * 7) % 20) / 10),
      new THREE.MeshBasicMaterial({
        color: winColor,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide
      })
    );
    holo.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    holo.position.set(side > 0 ? -d / 2 - 0.35 : d / 2 + 0.35, h * 0.82, (seed % 3) - 1);
    group.add(holo);

    // Antenne mit Blinklicht
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x222233, metalness: 0.8, roughness: 0.4 })
    );
    antenna.position.y = h + 1.2;
    group.add(antenna);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f })
    );
    beacon.position.y = h + 2.5;
    group.add(beacon);

    group.position.set(side * (28 + ((seed * 17) % 42)), 0, z);
    this.scene.add(group);

    return {
      group, body, sign, holo, antenna, beacon,
      baseW: w, baseH: h, baseD: d,
      phase: Math.random() * Math.PI * 2
    };
  }

  update(delta, move) {
    if (move <= 0) return;
    for (const b of this.buildings) {
      b.group.position.z += move;
      b.beacon.material.color.setHex(Math.sin(performance.now() * 0.004 + b.phase) > 0 ? 0xff3b2f : 0x33000a);
      if (b.group.position.z > 40) {
        b.group.position.z -= this.total;
        this.reroll(b);
      }
    }
  }

  reroll(b) {
    const h = 20 + Math.floor(Math.random() * 62);
    const w = 12 + Math.floor(Math.random() * 14);
    const d = 12 + Math.floor(Math.random() * 14);
    const sx = w / b.baseW;
    const sy = h / b.baseH;
    const sz = d / b.baseD;

    b.body.scale.set(sx, sy, sz);
    b.body.position.y = h / 2;
    b.sign.position.y = h * 0.62;
    b.sign.scale.x = Math.min(w * 0.5, 7) / 7;
    b.holo.position.y = h * 0.82;
    b.antenna.position.y = h + 1.2;
    b.beacon.position.y = h + 2.5;

    const color = WINDOW_COLORS[Math.floor(Math.random() * WINDOW_COLORS.length)];
    b.sign.material.emissive.setHex(color);
    b.holo.material.color.setHex(color);
  }
}

class ExhaustParticles {
  constructor(scene) {
    this.count = 200;
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.count * 3);
    this.colors = new Float32Array(this.count * 3);
    this.velocities = [];
    this.lifes = new Float32Array(this.count);
    this.maxLife = 0.7;
    this.cursor = 0;

    for (let i = 0; i < this.count; i++) {
      this.positions[i * 3] = 0;
      this.positions[i * 3 + 1] = -10;
      this.positions[i * 3 + 2] = 0;
      this.velocities.push({ x: 0, y: 0, z: 0 });
      this.lifes[i] = 0;
      this.colors[i * 3] = 1;
      this.colors[i * 3 + 1] = 0.4;
      this.colors[i * 3 + 2] = 0.1;
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.PointsMaterial({
      size: 0.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.colA = new THREE.Color(0xff5a2a);
    this.colB = new THREE.Color(0x00f0ff);
    this.colD = new THREE.Color(0x8f8f9f);
  }

  update(delta, car, boosting, drifting) {
    const rear = car.rearPosition();
    const ratio = Math.min(1, car.speed / (car.maxSpeed || 1));
    const emitRate = (boosting ? 130 : drifting ? 90 : 30 + ratio * 30);
    const emissions = Math.max(1, Math.round(emitRate * delta));

    for (let e = 0; e < emissions; e++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      this.lifes[i] = this.maxLife;
      this.positions[i * 3] = rear.x + (Math.random() - 0.5) * 0.6;
      this.positions[i * 3 + 1] = rear.y + (Math.random() - 0.5) * 0.15;
      this.positions[i * 3 + 2] = rear.z;

      let col;
      if (boosting) col = this.colB;
      else if (drifting) col = this.colD;
      else col = this.colA;
      const jitter = 0.75 + Math.random() * 0.5;
      this.colors[i * 3] = Math.min(1, col.r * jitter);
      this.colors[i * 3 + 1] = Math.min(1, col.g * jitter);
      this.colors[i * 3 + 2] = Math.min(1, col.b * jitter);

      this.velocities[i] = {
        x: (Math.random() - 0.5) * 1.6,
        y: 0.5 + Math.random() * 1.0,
        z: car.speed + (boosting ? 24 : drifting ? 10 : 5) + Math.random() * 4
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
    this.geometry.attributes.color.needsUpdate = true;
  }
}
