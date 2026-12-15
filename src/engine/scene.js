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

const DAY_COLORS = {
  ambient: new THREE.Color(0x8fa8d8),
  ambientIntensity: 1.7,
  sun: new THREE.Color(0xffe8c0),
  sunIntensity: 2.4,
  fog: new THREE.Color(0x9fc4e8),
  fogDensity: 0.0011,
  bloom: 0.28,
  exposure: 1.35
};

const BUILDING_COLORS = [0x14112e, 0x1b1540, 0x101530];
const WINDOW_COLORS = [0x9fe8ff, 0xffc9ee, 0xffe9a8, 0xc9b8ff, 0xa4ffb8];
const SIGN_TEXTS = ['NEON', 'VELOCITY', 'CYBER', 'NIGHT', 'CLUB 77', 'VOLT', 'KAIJU', 'ZONE'];

// Grosse, helle Fensterfassade: 8x20 Fenster pro Kachel, 72% beleuchtet
function makeWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#05030f';
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#0d0b20';
  for (let i = 0; i <= 8; i++) g.fillRect(i * 16 - 1, 0, 2, 256);
  for (let j = 0; j <= 20; j++) g.fillRect(0, j * 12 - 1, 128, 2);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 20; j++) {
      if (Math.random() < 0.72) {
        g.globalAlpha = 0.55 + Math.random() * 0.45;
        g.fillStyle = WINDOW_COLORS[(Math.random() * WINDOW_COLORS.length) | 0];
        g.fillRect(2 + i * 16, 2 + j * 12, 12, 8);
      }
    }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeSignTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(6, 4, 20, 0.5)';
  g.fillRect(0, 0, 256, 128);
  const hex = '#' + color.toString(16).padStart(6, '0');
  g.strokeStyle = hex;
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 116);
  g.fillStyle = hex;
  g.font = '900 54px "Orbitron", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 64);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '700 20px "Orbitron", Arial, sans-serif';
  g.fillText('24/7', 128, 104);
  return new THREE.CanvasTexture(c);
}

function makeSkyTexture(isDay) {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  if (isDay) {
    grad.addColorStop(0, '#2b6fd6');
    grad.addColorStop(0.45, '#7ec8f0');
    grad.addColorStop(0.75, '#cfe9ff');
    grad.addColorStop(1, '#ffd9a0');
  } else {
    grad.addColorStop(0, '#03020c');
    grad.addColorStop(0.5, '#0a0620');
    grad.addColorStop(0.8, '#1c0f3d');
    grad.addColorStop(1, '#3a1460');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 512);
  return new THREE.CanvasTexture(c);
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
    this.scene.fog = new THREE.FogExp2(ZONE_THEMES[1].fog, 0.0018);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 900);
    this.camera.position.set(0, 5.2, 10);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.85, 0.55, 0.12
    );
    this.composer.addPass(this.bloom);

    this.zone = 1;

    this.ambient = new THREE.AmbientLight(0x2a2350, 0.9);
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

    this.accentLights = [];
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight(0x00f0ff, ZONE_THEMES[1].intensity, 140, 2);
      light.position.set(0, 8, i === 0 ? 18 : -170);
      light.nightIntensity = ZONE_THEMES[1].intensity;
      this.scene.add(light);
      this.accentLights.push(light);
    }

    this.skyline = new Skyline(this.scene);
    this.particles = new ExhaustParticles(this.scene);
    this.stars = this.createStars();

    // Himmelskuppel fuer den Tag/Nacht-Zyklus
    const domeGeo = new THREE.SphereGeometry(680, 24, 16);
    this.nightDome = new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({
      map: makeSkyTexture(false),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false
    }));
    this.dayDome = new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({
      map: makeSkyTexture(true),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
      opacity: 0
    }));
    this.scene.add(this.nightDome);
    this.scene.add(this.dayDome);

    this.dayFactor = 0;
    this.dayTarget = false;
    this._ambNight = new THREE.Color(0x2a2350);
    this._sunNight = new THREE.Color(0x8a5cff);
    this._fogNight = new THREE.Color(ZONE_THEMES[1].fog);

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
    this._fogNight.setHex(t.fog);
    this.scene.fog.color.copy(this._fogNight);
    for (let i = 0; i < this.accentLights.length; i++) {
      this.accentLights[i].color.setHex(i === 0 ? t.accent : t.accent2);
      this.accentLights[i].nightIntensity = t.intensity;
      this.accentLights[i].intensity = t.intensity;
    }
  }

  setDayNight(isDay) {
    this.dayTarget = !!isDay;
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

    // Tag/Nacht-Uebergang (sanft)
    this.dayFactor += ((this.dayTarget ? 1 : 0) - this.dayFactor) * Math.min(1, delta * 1.5);
    const df = this.dayFactor;
    this.ambient.color.copy(this._ambNight).lerp(DAY_COLORS.ambient, df);
    this.ambient.intensity = 0.9 + (DAY_COLORS.ambientIntensity - 0.9) * df;
    this.sun.color.copy(this._sunNight).lerp(DAY_COLORS.sun, df);
    this.sun.intensity = 1.2 + (DAY_COLORS.sunIntensity - 1.2) * df;
    this.scene.fog.color.copy(this._fogNight).lerp(DAY_COLORS.fog, df);
    this.scene.fog.density = 0.0018 + (DAY_COLORS.fogDensity - 0.0018) * df;
    this.bloom.strength = 0.85 + (DAY_COLORS.bloom - 0.85) * df;
    this.renderer.toneMappingExposure = 1.2 + (DAY_COLORS.exposure - 1.2) * df;
    this.dayDome.material.opacity = df;
    this.stars.visible = df < 0.5;
    for (const light of this.accentLights) {
      light.intensity = (light.nightIntensity || 18) + (3 - (light.nightIntensity || 18)) * df;
    }

    const move = Math.max(car.speed, 0) * delta;
    for (const light of this.accentLights) {
      light.position.z += move;
      if (light.position.z > 40) light.position.z -= WORLD_LENGTH;
    }

    this.stars.position.z += move * 0.25;
    if (this.stars.position.z > 40) this.stars.position.z -= WORLD_LENGTH;

    this.skyline.update(delta, move, df);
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
    this.signTexs = SIGN_TEXTS.map((t, i) => makeSignTexture(t, WINDOW_COLORS[i % WINDOW_COLORS.length]));

    for (let i = 0; i < this.count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.buildings.push(this.createBuilding(side, -i * this.gap, i));
    }
  }

  createBuilding(side, z, seed) {
    const group = new THREE.Group();
    const h = 26 + ((seed * 37) % 60);
    const w = 14 + ((seed * 13) % 16);
    const d = 14 + ((seed * 7) % 16);
    const accent = WINDOW_COLORS[seed % WINDOW_COLORS.length];
    const stepped = seed % 4 === 0;

    const tex = makeWindowTexture();
    tex.repeat.set(Math.max(1, Math.round(w / 16)), Math.max(1, Math.round(h / 24)));

    const winBase = 2.0;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({
        color: BUILDING_COLORS[seed % BUILDING_COLORS.length],
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: winBase,
        metalness: 0.45,
        roughness: 0.55
      })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Neon-Eckleisten an allen vier Kanten
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x050510,
      emissive: accent,
      emissiveIntensity: 1.9
    });
    const strips = [];
    const stripGeo = new THREE.BoxGeometry(0.14, h, 0.14);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.set(sx * (w / 2 - 0.07), h / 2, sz * (d / 2 - 0.07));
        group.add(strip);
        strips.push(strip);
      }
    }

    // Abgesetzter Turmaufsatz (bricht die Kasten-Silhouette)
    const th = h * 0.32;
    const topBase = 1.8;
    const ttex = makeWindowTexture();
    ttex.repeat.set(Math.max(1, Math.round((w * 0.62) / 16)), Math.max(1, Math.round(th / 24)));
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.62, th, d * 0.62),
      new THREE.MeshStandardMaterial({
        color: BUILDING_COLORS[(seed + 1) % BUILDING_COLORS.length],
        emissive: 0xffffff,
        emissiveMap: ttex,
        emissiveIntensity: topBase,
        metalness: 0.45,
        roughness: 0.55
      })
    );
    top.position.y = h + th / 2;
    top.visible = stepped;
    group.add(top);

    const roofY = stepped ? h + th : h;

    // Dachaufbauten: Wassertank, Klimaanlage, Dachschild, Antenne mit Blinklicht
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1 + (seed % 3) * 0.4, 1.1 + (seed % 3) * 0.4, 1.6, 10),
      new THREE.MeshStandardMaterial({ color: 0x151229, metalness: 0.6, roughness: 0.5 })
    );
    tank.position.set(w * 0.22, roofY + 0.8, d * 0.18);
    group.add(tank);

    const acUnit = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.7, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x181430, metalness: 0.55, roughness: 0.55 })
    );
    acUnit.position.set(-w * 0.2, roofY + 0.35, -d * 0.2);
    group.add(acUnit);

    const roofSign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(w * 0.55, 9), 1.0, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x0a0a14, emissive: accent, emissiveIntensity: 2.0 })
    );
    roofSign.position.set(0, roofY + 0.5, side > 0 ? d / 2 - 0.3 : -(d / 2 - 0.3));
    group.add(roofSign);

    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 3.0, 6),
      new THREE.MeshStandardMaterial({ color: 0x222233, metalness: 0.8, roughness: 0.4 })
    );
    antenna.position.set(-w * 0.1, roofY + 1.5, 0);
    group.add(antenna);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f })
    );
    beacon.position.set(-w * 0.1, roofY + 3.1, 0);
    group.add(beacon);

    // Hologramm-Werbeschild (jedes dritte Gebaeude)
    let holo = null;
    if (seed % 3 === 0) {
      const signTex = this.signTexs[seed % this.signTexs.length];
      holo = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 4.5),
        new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide, toneMapped: false })
      );
      holo.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      holo.position.set(side > 0 ? -(d / 2 + 1.4) : d / 2 + 1.4, h * 0.72, (seed % 5) - 2);
      group.add(holo);
    }

    // Beleuchteter Erdgeschoss-Eingang
    const entrance = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, toneMapped: false })
    );
    entrance.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    entrance.position.set(side > 0 ? -(d / 2 + 0.05) : d / 2 + 0.05, 2.1, 0);
    group.add(entrance);

    group.position.set(side * (30 + ((seed * 17) % 40)), 0, z);
    this.scene.add(group);

    return {
      group, body, top, strips, stripMat, tank, acUnit, roofSign, antenna, beacon, holo, entrance,
      baseW: w, baseH: h, baseD: d, winBase, topBase,
      phase: Math.random() * Math.PI * 2
    };
  }

  update(delta, move, dayFactor) {
    if (move <= 0) return;
    const t = performance.now();
    const df = dayFactor || 0;
    const k = Math.min(1, (delta || 0.016) * 3);
    const winK = 1 - df * 0.88;
    const stripK = 1 - df * 0.92;
    for (const b of this.buildings) {
      b.group.position.z += move;
      const on = Math.sin(t * 0.004 + b.phase) > 0;
      if (df > 0.5) b.beacon.material.color.setHex(on ? 0x778899 : 0x445566);
      else b.beacon.material.color.setHex(on ? 0xff3b2f : 0x33000a);
      b.entrance.material.opacity = (0.55 + Math.sin(t * 0.002 + b.phase) * 0.25) * (1 - df * 0.75);
      if (b.holo) b.holo.visible = df < 0.5;
      b.body.material.emissiveIntensity += (b.winBase * winK - b.body.material.emissiveIntensity) * k;
      if (b.top.visible) b.top.material.emissiveIntensity += (b.topBase * winK - b.top.material.emissiveIntensity) * k;
      b.stripMat.emissiveIntensity += (1.9 * stripK - b.stripMat.emissiveIntensity) * k;
      b.roofSign.material.emissiveIntensity += (2.0 * stripK - b.roofSign.material.emissiveIntensity) * k;
      if (b.group.position.z > 40) {
        b.group.position.z -= this.total;
        this.reroll(b);
      }
    }
  }

  reroll(b) {
    const h = 26 + Math.floor(Math.random() * 60);
    const w = 14 + Math.floor(Math.random() * 16);
    const d = 14 + Math.floor(Math.random() * 16);
    const stepped = Math.random() < 0.25;
    const sx = w / b.baseW;
    const sy = h / b.baseH;
    const sz = d / b.baseD;
    const accent = WINDOW_COLORS[Math.floor(Math.random() * WINDOW_COLORS.length)];

    b.winBase = 1.6 + Math.random() * 1.0;
    b.body.scale.set(sx, sy, sz);
    b.body.position.y = h / 2;
    b.body.material.emissiveIntensity = b.winBase;
    b.topBase = 1.8;

    for (const s of b.strips) {
      s.scale.set(1, sy, 1);
      s.position.y = h / 2;
    }
    b.stripMat.emissive.setHex(accent);

    b.top.visible = stepped;
    b.top.scale.set(sx, sy, sz);
    b.top.position.y = h + (h * 0.32) / 2;

    const roofY = stepped ? h * 1.32 : h;
    b.tank.position.y = roofY + 0.8;
    b.acUnit.position.y = roofY + 0.35;
    b.roofSign.position.y = roofY + 0.5;
    b.roofSign.material.emissive.setHex(accent);
    b.antenna.position.y = roofY + 1.5;
    b.beacon.position.y = roofY + 3.1;
    if (b.holo) {
      b.holo.position.y = h * 0.72;
      b.holo.material.map = this.signTexs[Math.floor(Math.random() * this.signTexs.length)];
      b.holo.material.needsUpdate = true;
    }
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
