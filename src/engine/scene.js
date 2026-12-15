import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { curveOffset, curveYaw } from './track.js';
import { CityProps } from './city.js';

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
  bloom: 0.22,
  exposure: 1.35
};

const BUILDING_COLORS = [0x14112e, 0x1b1540, 0x101530];
const DAY_BUILDING_COLOR = new THREE.Color(0xb8c2d2);
const DAY_BUILDING_COLOR_TOP = new THREE.Color(0x9fb0c4);
const DAY_ROOF_COLOR = new THREE.Color(0x99a3b3);
const WINDOW_COLORS = [0x9fe8ff, 0xffc9ee, 0xffe9a8, 0xc9b8ff, 0xa4ffb8];
const SIGN_TEXTS = ['NEON', 'VELOCITY', 'CYBER', 'NIGHT', 'CLUB 77', 'VOLT', 'KAIJU', 'ZONE'];

function makeWindowTexture(isDay) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = isDay ? '#c9d2de' : '#05030f';
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = isDay ? '#9aa6b8' : '#0d0b20';
  for (let i = 0; i <= 8; i++) g.fillRect(i * 16 - 1, 0, 2, 256);
  for (let j = 0; j <= 20; j++) g.fillRect(0, j * 12 - 1, 128, 2);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 20; j++) {
      if (isDay) {
        g.fillStyle = '#38424f';
        g.fillRect(2 + i * 16, 2 + j * 12, 12, 8);
        if (Math.random() < 0.14) {
          g.fillStyle = Math.random() < 0.7 ? '#dfe9f5' : '#9fc8ff';
          g.fillRect(2 + i * 16, 2 + j * 12, 12, 8);
        }
      } else if (Math.random() < 0.72) {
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

function makeWindowTextureDark(isDay) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = isDay ? '#8f9aa8' : '#04030c';
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = isDay ? '#7a8594' : '#0a0918';
  for (let i = 0; i <= 8; i++) g.fillRect(i * 16 - 1, 0, 2, 256);
  for (let j = 0; j <= 20; j++) g.fillRect(0, j * 12 - 1, 128, 2);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 20; j++) {
      if (isDay) {
        g.fillStyle = '#2f3844';
        g.fillRect(2 + i * 16, 2 + j * 12, 12, 8);
        if (Math.random() < 0.1) {
          g.fillStyle = '#dfe9f5';
          g.fillRect(2 + i * 16, 2 + j * 12, 12, 8);
        }
      } else if (Math.random() < 0.22) {
        g.globalAlpha = 0.4 + Math.random() * 0.5;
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
  c.width = 64;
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
  g.fillRect(0, 0, 64, 512);
  if (isDay) {
    for (let i = 0; i < 14; i++) {
      const y = 60 + Math.random() * 300;
      const x = Math.random() * 64;
      const w = 4 + Math.random() * 10;
      const h = 1.5 + Math.random() * 3;
      g.globalAlpha = 0.35 + Math.random() * 0.5;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    const sun = g.createRadialGradient(32, 170, 2, 32, 170, 34);
    sun.addColorStop(0, 'rgba(255,255,240,1)');
    sun.addColorStop(0.25, 'rgba(255,244,200,0.9)');
    sun.addColorStop(1, 'rgba(255,240,180,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, 64, 512);
  }
  return new THREE.CanvasTexture(c);
}

function makeFarSkylineTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 1024, 256);
  let x = 0;
  while (x < 1024) {
    const w = 36 + Math.random() * 60;
    const h = 60 + Math.random() * 190;
    const y0 = 256 - h;
    g.fillStyle = 'rgba(8, 8, 26, 0.92)';
    g.fillRect(x, y0, w, h);
    for (let wy = y0 + 10; wy < 246; wy += 14) {
      for (let wx = x + 6; wx < x + w - 6; wx += 12) {
        if (Math.random() < 0.18) {
          const cols = ['#9fe8ff', '#ffd27a', '#ffb3e6', '#a4ffb8'];
          g.fillStyle = cols[(Math.random() * cols.length) | 0];
          g.globalAlpha = 0.25 + Math.random() * 0.5;
          g.fillRect(wx, wy, 4, 6);
          g.globalAlpha = 1;
        }
      }
    }
    if (Math.random() < 0.4) {
      g.fillStyle = 'rgba(8, 8, 26, 0.92)';
      g.fillRect(x + w * 0.3, y0 - 14, 2, 14);
    }
    x += w + 6 + Math.random() * 20;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 2;
  return tex;
}

function makeCityEnvTexture(isDay) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  if (isDay) {
    grad.addColorStop(0, '#4a7cc9');
    grad.addColorStop(0.5, '#9fc4e8');
    grad.addColorStop(0.75, '#cfe4f5');
    grad.addColorStop(1, '#8a94a8');
  } else {
    grad.addColorStop(0, '#020208');
    grad.addColorStop(0.55, '#0a0620');
    grad.addColorStop(0.8, '#1a0f38');
    grad.addColorStop(1, '#2a1448');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);

  const horizon = 330;
  for (let x = 0; x < 1024; x += 26) {
    const h = 30 + Math.random() * 150;
    const bw = 18 + Math.random() * 14;
    g.fillStyle = isDay ? '#5a6a82' : '#0a0818';
    g.fillRect(x, horizon - h, bw, h);
    if (!isDay) {
      for (let wy = 0; wy < h - 8; wy += 9) {
        for (let wx = 0; wx < bw - 4; wx += 7) {
          if (Math.random() < 0.28) {
            g.fillStyle = ['#ffd27a', '#9fe8ff', '#ffb3e6', '#a4ffb8'][(Math.random() * 4) | 0];
            g.globalAlpha = 0.4 + Math.random() * 0.6;
            g.fillRect(x + 2 + wx, horizon - h + 3 + wy, 3, 4);
            g.globalAlpha = 1;
          }
        }
      }
    }
  }

  const gg = g.createLinearGradient(0, horizon, 0, 512);
  gg.addColorStop(0, isDay ? '#3a4250' : '#050308');
  gg.addColorStop(1, isDay ? '#2a3038' : '#020104');
  g.fillStyle = gg;
  g.fillRect(0, horizon, 1024, 512);
  if (!isDay) {
    for (let i = 0; i < 44; i++) {
      const x = Math.random() * 1024;
      const y = horizon + 8 + Math.random() * 130;
      g.fillStyle = Math.random() < 0.5 ? 'rgba(0,240,255,0.10)' : 'rgba(255,46,196,0.10)';
      g.fillRect(x, y, 6 + Math.random() * 26, 1.5);
    }
  }
  return new THREE.CanvasTexture(c);
}

export class GameScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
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
    const nightTex = makeCityEnvTexture(false);
    nightTex.mapping = THREE.EquirectangularReflectionMapping;
    const dayTex = makeCityEnvTexture(true);
    dayTex.mapping = THREE.EquirectangularReflectionMapping;
    this.envNight = pmrem.fromEquirectangular(nightTex).texture;
    this.envDay = pmrem.fromEquirectangular(dayTex).texture;
    pmrem.dispose();
    this.scene.environment = this.envNight;

    const hdrTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      type: THREE.HalfFloatType,
      samples: this.renderer.capabilities.isWebGL2 ? 4 : 0
    });
    this.composer = new EffectComposer(this.renderer, hdrTarget);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.6, 0.35, 1.05
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.zone = 1;

    this.ambient = new THREE.AmbientLight(0x2a2350, 0.9);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0x8a5cff, 1.2);
    this.sun.position.set(30, 60, -80);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -80;
    this.sun.shadow.camera.right = 80;
    this.sun.shadow.camera.top = 80;
    this.sun.shadow.camera.bottom = -80;
    this.sun.shadow.camera.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);

    this.rim = new THREE.DirectionalLight(0x00f0ff, 1.5);
    this.rim.position.set(0, 3.5, 13);
    this.scene.add(this.rim);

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
    this.lamps = new StreetLamps(this.scene);
    this.city = new CityProps(this.scene);

    this.farSky = new THREE.Mesh(
      new THREE.PlaneGeometry(480, 230),
      new THREE.MeshBasicMaterial({
        map: makeFarSkylineTexture(),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false
      })
    );
    this.farSky.position.set(0, 115, -440);
    this.farSky.frustumCulled = false;
    this.scene.add(this.farSky);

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

  update(delta, car, boosting, wd) {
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

    // Blickziel folgt der Kurve: sanfter Yaw in Kurvenrichtung
    const yaw = curveYaw(wd || 0);
    this.camera.lookAt(car.group.position.x * 0.6 + yaw * 5, 1.4, -14);

    this.dayFactor += ((this.dayTarget ? 1 : 0) - this.dayFactor) * Math.min(1, delta * 1.5);
    const df = this.dayFactor;
    this.ambient.color.copy(this._ambNight).lerp(DAY_COLORS.ambient, df);
    this.ambient.intensity = 0.9 + (DAY_COLORS.ambientIntensity - 0.9) * df;
    this.sun.color.copy(this._sunNight).lerp(DAY_COLORS.sun, df);
    this.sun.intensity = 1.2 + (DAY_COLORS.sunIntensity - 1.2) * df;
    this.scene.fog.color.copy(this._fogNight).lerp(DAY_COLORS.fog, df);
    this.scene.fog.density = 0.0018 + (DAY_COLORS.fogDensity - 0.0018) * df;
    this.bloom.strength = 0.6 + (DAY_COLORS.bloom - 0.6) * df;
    this.renderer.toneMappingExposure = 1.2 + (DAY_COLORS.exposure - 1.2) * df;
    this.scene.environment = df > 0.5 ? this.envDay : this.envNight;
    this.dayDome.material.opacity = df;
    this.stars.visible = df < 0.5;
    for (const light of this.accentLights) {
      light.intensity = (light.nightIntensity || 18) + (3 - (light.nightIntensity || 18)) * df;
    }

    this.rim.position.x = car.group.position.x * 0.7;
    this.rim.intensity = 1.5 * (1 - df * 0.8);
    this.rim.color.setHex(df > 0.5 ? 0xbfd8ff : 0x00f0ff);

    const move = Math.max(car.speed, 0) * delta;
    for (const light of this.accentLights) {
      light.position.z += move;
      if (light.position.z > 40) light.position.z -= WORLD_LENGTH;
    }

    this.farSky.material.map.offset.x += move / 480;
    this.farSky.material.opacity = 0.85 - df * 0.45;

    this.stars.position.z += move * 0.25;
    if (this.stars.position.z > 40) this.stars.position.z -= WORLD_LENGTH;

    this.skyline.update(delta, move, df, wd || 0);
    this.particles.update(delta, car, boosting, car.drifting);
    this.lamps.update(delta, move, df, wd || 0);
    this.city.update(delta, move, wd || 0, df);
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

    const useDark = seed % 3 === 0;
    const bodyNightTex = useDark ? makeWindowTextureDark(false) : makeWindowTexture(false);
    const bodyDayTex = useDark ? makeWindowTextureDark(true) : makeWindowTexture(true);
    const repX = Math.max(1, Math.round(w / 16));
    const repY = Math.max(1, Math.round(h / 24));
    bodyNightTex.repeat.set(repX, repY);
    bodyDayTex.repeat.set(repX, repY);

    const winBase = 2.0;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: BUILDING_COLORS[seed % BUILDING_COLORS.length],
      map: bodyNightTex,
      emissive: 0xffffff,
      emissiveMap: bodyNightTex,
      emissiveIntensity: winBase,
      metalness: 0.45,
      roughness: 0.4 + (seed % 5) * 0.05
    });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      bodyMat
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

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

    const th = h * 0.32;
    const topBase = 1.8;
    const tNight = makeWindowTexture();
    const tDay = makeWindowTexture(true);
    const trepX = Math.max(1, Math.round((w * 0.62) / 16));
    const trepY = Math.max(1, Math.round(th / 24));
    tNight.repeat.set(trepX, trepY);
    tDay.repeat.set(trepX, trepY);
    const topMat = new THREE.MeshStandardMaterial({
      color: BUILDING_COLORS[(seed + 1) % BUILDING_COLORS.length],
      map: tNight,
      emissive: 0xffffff,
      emissiveMap: tNight,
      emissiveIntensity: topBase,
      metalness: 0.45,
      roughness: 0.55
    });
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.62, th, d * 0.62),
      topMat
    );
    top.position.y = h + th / 2;
    top.visible = stepped;
    group.add(top);

    const roofY = stepped ? h + th : h;

    const tankMat = new THREE.MeshStandardMaterial({ color: 0x151229, metalness: 0.6, roughness: 0.5 });
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1 + (seed % 3) * 0.4, 1.1 + (seed % 3) * 0.4, 1.6, 10),
      tankMat
    );
    tank.position.set(w * 0.22, roofY + 0.8, d * 0.18);
    group.add(tank);

    const acMat = new THREE.MeshStandardMaterial({ color: 0x181430, metalness: 0.55, roughness: 0.55 });
    const acUnit = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.7, 1.2),
      acMat
    );
    acUnit.position.set(-w * 0.2, roofY + 0.35, -d * 0.2);
    group.add(acUnit);

    const roofSign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(w * 0.55, 9), 1.0, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x0a0a14, emissive: accent, emissiveIntensity: 2.0 })
    );
    roofSign.position.set(0, roofY + 0.5, side > 0 ? d / 2 - 0.3 : -(d / 2 - 0.3));
    group.add(roofSign);

    let band = null;
    if (seed % 2 === 0) {
      band = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.98, 0.16, d * 0.98),
        new THREE.MeshStandardMaterial({ color: 0x050510, emissive: accent, emissiveIntensity: 2.0 })
      );
      band.position.y = roofY + 0.08;
      group.add(band);
    }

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

    const entrance = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 4.2),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, toneMapped: false })
    );
    entrance.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    entrance.position.set(side > 0 ? -(d / 2 + 0.05) : d / 2 + 0.05, 2.1, 0);
    group.add(entrance);

    const baseX = side * (30 + ((seed * 17) % 40));
    group.position.set(baseX, 0, z);
    if (seed % 5 === 0) group.rotation.y = (Math.random() - 0.5) * 0.5;
    this.scene.add(group);

    return {
      group, body, top, strips, stripMat, tank, acUnit, tankMat, acMat, roofSign, band, antenna, beacon, holo, entrance,
      baseW: w, baseH: h, baseD: d, winBase, topBase, baseX,
      bodyNightTex, bodyDayTex, topNightTex: tNight, topDayTex: tDay,
      nightColor: bodyMat.color.clone(),
      topNightColor: topMat.color.clone(),
      nightTank: new THREE.Color(0x151229),
      nightAc: new THREE.Color(0x181430),
      dayTexOn: false,
      phase: Math.random() * Math.PI * 2
    };
  }

  update(delta, move, dayFactor, wd) {
    if (move <= 0 && wd === 0) return;
    const t = performance.now();
    const df = dayFactor || 0;
    const k = Math.min(1, (delta || 0.016) * 3);
    const winK = 1 - df * 0.93;
    const stripK = 1 - df * 0.92;

    const dayTexOn = df > 0.5;

    for (const b of this.buildings) {
      b.group.position.z += move;
      if (b.group.position.z > 40) {
        b.group.position.z -= this.total;
        this.reroll(b);
      }
      // Gebäude folgen der Kurve
      b.group.position.x = b.baseX + curveOffset(wd - b.group.position.z);

      const on = Math.sin(t * 0.004 + b.phase) > 0;
      if (df > 0.5) b.beacon.material.color.setHex(on ? 0x778899 : 0x445566);
      else b.beacon.material.color.setHex(on ? 0xff3b2f : 0x33000a);
      b.entrance.material.opacity = (0.55 + Math.sin(t * 0.002 + b.phase) * 0.25) * (1 - df * 0.85);
      if (b.holo) b.holo.visible = df < 0.5;

      if (dayTexOn !== b.dayTexOn) {
        b.dayTexOn = dayTexOn;
        const tex = dayTexOn ? b.bodyDayTex : b.bodyNightTex;
        b.body.material.map = tex;
        b.body.material.emissiveMap = tex;
        b.body.material.needsUpdate = true;
        if (b.top.visible) {
          const ttex = dayTexOn ? b.topDayTex : b.topNightTex;
          b.top.material.map = ttex;
          b.top.material.emissiveMap = ttex;
          b.top.material.needsUpdate = true;
        }
      }

      b.body.material.color.copy(b.nightColor).lerp(DAY_BUILDING_COLOR, df);
      b.body.material.emissiveIntensity += (b.winBase * winK - b.body.material.emissiveIntensity) * k;
      if (b.top.visible) {
        b.top.material.color.copy(b.topNightColor).lerp(DAY_BUILDING_COLOR_TOP, df);
        b.top.material.emissiveIntensity += (b.topBase * winK - b.top.material.emissiveIntensity) * k;
      }
      b.stripMat.emissiveIntensity += (1.9 * stripK - b.stripMat.emissiveIntensity) * k;
      b.roofSign.material.emissiveIntensity += (2.0 * stripK - b.roofSign.material.emissiveIntensity) * k;
      if (b.band) b.band.material.emissiveIntensity += (2.0 * stripK - b.band.material.emissiveIntensity) * k;

      b.tankMat.color.copy(b.nightTank).lerp(DAY_ROOF_COLOR, df);
      b.acMat.color.copy(b.nightAc).lerp(DAY_ROOF_COLOR, df);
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
    if (b.band) {
      b.band.scale.set(sx, 1, sz);
      b.band.position.y = roofY + 0.08;
      b.band.material.emissive.setHex(accent);
    }
    b.antenna.position.y = roofY + 1.5;
    b.beacon.position.y = roofY + 3.1;
    if (b.holo) {
      b.holo.position.y = h * 0.72;
      b.holo.material.map = this.signTexs[Math.floor(Math.random() * this.signTexs.length)];
      b.holo.material.needsUpdate = true;
    }
  }
}

class StreetLamps {
  constructor(scene) {
    this.scene = scene;
    this.total = WORLD_LENGTH;
    this.gap = 110;
    this.count = Math.floor(this.total / this.gap);
    this.offset = 0;

    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 7, 6);
    const headGeo = new THREE.BoxGeometry(1.0, 0.16, 0.34);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x0c0c16, metalness: 0.75, roughness: 0.4 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffe8c0, emissive: 0xffd9a0, emissiveIntensity: 2.4 });

    this.poles = new THREE.InstancedMesh(poleGeo, poleMat, this.count * 2);
    this.heads = new THREE.InstancedMesh(headGeo, this.headMat, this.count * 2);
    this.poles.frustumCulled = false;
    this.heads.frustumCulled = false;
    this.scene.add(this.poles);
    this.scene.add(this.heads);

    this.lights = [];
    for (let k = 0; k < 3; k++) {
      const pl = new THREE.PointLight(0xffd9a0, 9, 34, 2);
      pl.position.set((k % 2 === 0 ? -1 : 1) * 10.5, 6, 0);
      this.scene.add(pl);
      this.lights.push(pl);
    }
    this.dummy = new THREE.Object3D();
  }

  update(delta, move, dayFactor, wd) {
    this.offset = (this.offset + move) % this.total;
    const d = this.dummy;
    const df = dayFactor || 0;

    for (let i = 0; i < this.count; i++) {
      let z = (25 - i * this.gap + this.offset) % this.total;
      if (z > 40) z -= this.total;
      const off = curveOffset(wd - z);
      for (const side of [-1, 1]) {
        const idx = i * 2 + (side === -1 ? 0 : 1);
        const x = side * 10.5 + off;
        d.position.set(x, 0, z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.poles.setMatrixAt(idx, d.matrix);
        d.position.set(x, 6.95, z);
        d.updateMatrix();
        this.heads.setMatrixAt(idx, d.matrix);
      }
    }
    this.poles.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;

    const lightIdx = [0, Math.floor(this.count / 3), Math.floor((2 * this.count) / 3)];
    for (let k = 0; k < this.lights.length; k++) {
      const i = lightIdx[k];
      let z = (25 - i * this.gap + this.offset) % this.total;
      if (z > 40) z -= this.total;
      this.lights[k].position.z = z;
      this.lights[k].position.x = (k % 2 === 0 ? -1 : 1) * 10.5 + curveOffset(wd - z);
      this.lights[k].intensity = 9 * (1 - df * 0.85);
    }

    this.headMat.emissiveIntensity += ((2.4 * (1 - df * 0.85)) - this.headMat.emissiveIntensity) * Math.min(1, (delta || 0.016) * 3);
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
