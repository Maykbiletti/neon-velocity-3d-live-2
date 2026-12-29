import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Track } from './track.js';
import { World } from './world.js';
import { Sky, SKY_CONST } from './sky.js';
import { ExhaustParticles, SmokeParticles, Rain } from './particles.js';
import { ChaseCamera } from './camera.js';
import { QualityManager } from './quality.js';
import { sampleRoad } from './road.js';
import { makeCityEnvTexture } from './env.js';

// Szene: Renderer, Post-Processing, Licht, Fahrbahn, Stadt, Himmel, Partikel,
// Kamera und automatische Qualitaetsanpassung. Die Spiel-Logik bleibt in main.js.

export class GameScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.quality = new QualityManager(this.renderer);
    this.quality.apply();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY_CONST.NIGHT.bg);
    this.scene.fog = new THREE.FogExp2(SKY_CONST.NIGHT.fog, SKY_CONST.NIGHT.fogDensity);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.2, 900);
    this.chase = new ChaseCamera(this.camera);

    // Umgebungsreflexionen fuer Lack und nassen Asphalt
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const nightTex = makeCityEnvTexture(false);
    const dayTex = makeCityEnvTexture(true);
    this.envNight = pmrem.fromEquirectangular(nightTex).texture;
    this.envDay = pmrem.fromEquirectangular(dayTex).texture;
    nightTex.dispose();
    dayTex.dispose();
    pmrem.dispose();
    this.scene.environment = this.envNight;

    // Post-Processing
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(
      window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: this.quality.msaa }
    ));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.62, 0.4, 1.0);
    this.bloomBase = 0.62;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.buildLights();

    this.sky = new Sky(this.scene, this.renderer);
    this.track = new Track(this.scene);
    this.world = new World(this.scene);
    this.exhaust = new ExhaustParticles(this.scene);
    this.smoke = new SmokeParticles(this.scene);
    this.rain = new Rain(this.scene);

    this.dayFactor = 0;
    this.dayTarget = 0;
    this.wetTarget = 0.35;
    this.wet = 0.35;
    this.zone = 1;
    // Drei Farbwelten; im Endlos-Modus waechst die Zone ueber 3 hinaus und
    // die Palette rotiert (Index immer 1..3).
    this.zoneColors = { 1: 0x00f0ff, 2: 0xff2ec4, 3: 0xffb300 };
    this.fogColor = new THREE.Color(SKY_CONST.NIGHT.fog);
    this.slowTime = 0;
    this.camera.position.set(0, 5, 10);

    window.addEventListener('resize', () => this.resize());
  }

  buildLights() {
    this.ambient = new THREE.AmbientLight(SKY_CONST.NIGHT.ambient, SKY_CONST.NIGHT.ambientI);
    this.scene.add(this.ambient);
    this.hemi = new THREE.HemisphereLight(0x8899cc, 0x1a1a28, 0.5);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(SKY_CONST.NIGHT.sun, SKY_CONST.NIGHT.sunI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.quality.shadowMapSize, this.quality.shadowMapSize);
    const sc = this.sun.shadow.camera;
    sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;

    this.rim = new THREE.DirectionalLight(SKY_CONST.NIGHT.rim, SKY_CONST.NIGHT.rimI);
    this.rim.position.set(0, 3.5, 13);
    this.scene.add(this.rim);
    // Zielpunkt mitfuehren: ohne eigenen Target zeigt ein DirectionalLight
    // immer auf den Weltursprung – am Auto vorbei, sobald es losfaehrt.
    this.rimTarget = new THREE.Object3D();
    this.scene.add(this.rimTarget);
    this.rim.target = this.rimTarget;

    this.accentLights = [];
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight(0x00f0ff, 16, 90, 2);
      this.accentLights.push(light);
      this.scene.add(light);
    }
  }

  setZone(zone) { this.zone = zone; }
  setDayNight(isDay) { this.dayTarget = isDay ? 1 : 0; }
  setWetness(wet) { this.wetTarget = wet; }
  addShake(amount) { this.chase.addShake(amount); }

  // Zonenfarbe: im Endlos-Modus rotiert die Palette bei jeder Zone weiter,
  // statt nach Zone 3 auf der letzten Farbe stehen zu bleiben.
  zoneColor() {
    return this.zoneColors[((Math.max(1, Math.floor(this.zone)) - 1) % 3) + 1] || 0x00f0ff;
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

  enterMenu(car) {
    this.chase.setMode('menu');
    this.chase.orbit = 2.2;
  }

  enterGame(car) {
    this.chase.setMode('chase');
    this.track.reset(car.s);
    this.chase.snapTo(car);
  }

  updateMenu(delta, car) {
    this.updateEnvironment(delta, car, true);
    this.track.update(delta, car.s, this.dayFactor, this.wet, this.zone);
    this.world.update(delta, car.s, this.dayFactor, this.wet, performance.now());
    this.chase.updateMenu(delta, car);
    this.grade(delta);
  }

  update(delta, car) {
    this.updateEnvironment(delta, car, false);
    this.track.update(delta, car.s, this.dayFactor, this.wet, this.zone);
    this.world.update(delta, car.s, this.dayFactor, this.wet, performance.now());
    this.exhaust.update(delta, car);
    this.smoke.update(delta, car, this.wet, car.drifting);
    this.rain.update(delta, this.wet, car.group.position, car.speed);
    this.chase.update(delta, car, car.boosting);
    this.grade(delta);
  }

  updateEnvironment(delta, car, menu) {
    this.dayFactor += (this.dayTarget - this.dayFactor) * Math.min(1, delta * 2.0);
    const df = this.dayFactor;

    this.wet += (this.wetTarget - this.wet) * Math.min(1, delta * 0.7);
    const wf = this.wet;

    this.sky.update(delta, df, wf, car.group.position, this.camera.position, this.fogColor);
    this.scene.fog.color.copy(this.fogColor);
    this.scene.fog.density = (SKY_CONST.NIGHT.fogDensity + (SKY_CONST.DAY.fogDensity - SKY_CONST.NIGHT.fogDensity) * df) * (1 + wf * 0.9);
    this.scene.background.copy(this.fogColor);

    this.sky.applyLights({
      ambient: this.ambient, sun: this.sun, rim: this.rim, bloom: this.bloom, renderer: this.renderer
    }, df, wf);
    this.hemi.intensity = 0.45 + df * 1.1;
    // Bloom-Staerke absolut setzen (vorher multiplikativ pro Bild -> sie lief
    // ueber die Zeit gegen 0 aus).
    this.bloom.strength = this.bloomBase * (1 - wf * 0.25);

    const p = car.group.position;
    this.sunTarget.position.set(p.x, p.y, p.z - 8);
    this.sun.position.set(p.x + 38, p.y + 62, p.z - 16);

    const env = df > 0.5 ? this.envDay : this.envNight;
    if (this.scene.environment !== env) this.scene.environment = env;

    const zc = this.zoneColor();
    for (let i = 0; i < this.accentLights.length; i++) {
      const light = this.accentLights[i];
      const ahead = car.s + (i === 0 ? 26 : 92);
      const r = sampleRoad(ahead, roadScratch);
      light.position.set(r.x, r.y + 9, r.z);
      light.color.setHex(zc);
      light.intensity = (1 - df * 0.9) * (16 + Math.sin(performance.now() * 0.003 + i) * 3);
    }
    this.rim.position.set(p.x, p.y + 4, p.z + 12);
    this.rimTarget.position.set(p.x, p.y + 0.6, p.z - 2);
  }

  grade(delta) {
    const fps = this.quality.sample(this.frameTime || delta);
    if (fps < 34) {
      this.slowTime += delta;
      if (this.slowTime > 2.2) {
        this.slowTime = 0;
        if (this.quality.downgrade()) this.applyQuality();
      }
    } else {
      this.slowTime = Math.max(0, this.slowTime - delta * 0.5);
    }
  }

  applyQuality() {
    const q = this.quality;
    this.renderer.setPixelRatio(q.pixelRatio);
    this.renderer.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    this.bloom.enabled = q.bloom;
    this.rain.points.visible = q.rain;
    this.smoke.points.visible = q.particles;
    this.exhaust.points.visible = q.particles;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  render() {
    this.composer.render();
  }
}

const roadScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
