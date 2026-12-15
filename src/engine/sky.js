import * as THREE from 'three';

// Himmel, Lichteinstellungen und Wetter (Sonne, Regen, Nebel).
// Die Tag/Nacht-Umschaltung laeuft ueber Faktoren (0 = Nacht, 1 = Tag),
// die Szene und Fahrbahn gemeinsam verwenden.

const NIGHT = {
  bg: 0x05060f,
  fog: 0x0a0c18,
  fogDensity: 0.0016,
  ambient: 0x2a2350,
  ambientI: 0.85,
  sun: 0x8a5cff,
  sunI: 1.15,
  rim: 0x00f0ff,
  rimI: 1.4,
  exposure: 1.15,
  bloom: 0.62
};

const DAY = {
  bg: 0x7fb4e6,
  fog: 0xa8c8e8,
  fogDensity: 0.0009,
  ambient: 0x9fb8dc,
  ambientI: 1.8,
  sun: 0xfff0d0,
  sunI: 2.6,
  rim: 0xbfd8ff,
  rimI: 0.5,
  exposure: 1.32,
  bloom: 0.24
};

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunDir = new THREE.Vector3(0.35, 0.72, -0.6).normalize();
    this.buildDome();
    this.buildClouds();
  }

  makeSkyTexture(isDay) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 512;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 512);
    if (isDay) {
      grad.addColorStop(0, '#2f6fce');
      grad.addColorStop(0.45, '#7ec8f0');
      grad.addColorStop(0.75, '#d6ecff');
      grad.addColorStop(1, '#ffe0b0');
    } else {
      grad.addColorStop(0, '#02030a');
      grad.addColorStop(0.5, '#080a1c');
      grad.addColorStop(0.8, '#161034');
      grad.addColorStop(1, '#2a1650');
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 512);
    if (!isDay) {
      for (let i = 0; i < 120; i++) {
        g.fillStyle = 'rgba(255,255,255,' + (0.25 + Math.random() * 0.7).toFixed(2) + ')';
        g.fillRect(Math.random() * 64, Math.random() * 300, 1, 1);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  buildDome() {
    const geo = new THREE.SphereGeometry(760, 32, 20);
    this.nightDome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: this.makeSkyTexture(false), side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false
    }));
    this.dayDome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: this.makeSkyTexture(true), side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false,
      transparent: true, opacity: 0
    }));
    this.nightDome.renderOrder = -10;
    this.dayDome.renderOrder = -9;
    this.scene.add(this.nightDome);
    this.scene.add(this.dayDome);

    // Sonnenscheibe (nur Tag)
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0xfff6d8, transparent: true, opacity: 0.95, depthWrite: false, fog: false, blending: THREE.AdditiveBlending
    }));
    sunSprite.scale.set(70, 70, 1);
    this.sunSprite = sunSprite;
    this.scene.add(sunSprite);
  }

  buildClouds() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) {
      const x = 20 + Math.random() * 88;
      const y = 40 + Math.random() * 48;
      const r = 10 + Math.random() * 24;
      const grd = g.createRadialGradient(x, y, 1, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,0.55)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.0, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide
    });
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(180, 90), this.cloudMat);
      m.position.set((i - 2.5) * 130, 120 + Math.random() * 40, -260 - Math.random() * 200);
      m.rotation.y = (Math.random() - 0.5) * 0.3;
      this.scene.add(m);
      this.clouds.push(m);
    }
  }

  // Aktualisiert Himmel, Sonne, Wolken; gibt das Tag/Nacht-Mischverhaeltnis zurueck
  update(delta, dayFactor, wet, carPos, camPos, fogColorTarget) {
    const df = dayFactor;
    const wf = wet || 0;

    this.dayDome.material.opacity = df;
    this.nightDome.visible = df < 0.98;
    // Wolken bei Tag + Regen sichtbar
    this.cloudMat.opacity = df * (0.25 + wf * 0.5);
    for (const c of this.clouds) c.visible = this.cloudMat.opacity > 0.02;

    // Himmel folgt der Kamera (Dome bleibt um die Kamera zentriert)
    this.nightDome.position.copy(camPos);
    this.dayDome.position.copy(camPos);
    // Sonne weit weg in Richtung Sonnenstand
    this.sunSprite.position.copy(camPos).addScaledVector(this.sunDir, 620);
    this.sunSprite.material.opacity = Math.max(0, df * (1 - wf * 0.85) * 0.95);
    this.sunSprite.visible = this.sunSprite.material.opacity > 0.02;

    // Sonniger Himmel bei Regen etwas grauer
    if (fogColorTarget) {
      const nightFog = tempCol.setHex(NIGHT.fog);
      const dayFog = tempCol2.setHex(DAY.fog);
      const dayGrey = tempCol3.setHex(0x9aa8b8);
      dayFog.lerp(dayGrey, wf * 0.7);
      fogColorTarget.copy(nightFog).lerp(dayFog, df);
    }
  }

  applyLights(lights, df, wet) {
    const wf = wet || 0;
    const amb = tempCol.setHex(NIGHT.ambient).lerp(tempCol2.setHex(DAY.ambient), df);
    lights.ambient.color.copy(amb);
    lights.ambient.intensity = NIGHT.ambientI + (DAY.ambientI - NIGHT.ambientI) * df;

    lights.sun.color.copy(tempCol.setHex(NIGHT.sun).lerp(tempCol4.setHex(DAY.sun), df));
    lights.sun.intensity = (NIGHT.sunI + (DAY.sunI - NIGHT.sunI) * df) * (1 - wf * df * 0.55);

    lights.rim.color.copy(tempCol.setHex(NIGHT.rim).lerp(tempCol4.setHex(DAY.rim), df));
    lights.rim.intensity = NIGHT.rimI + (DAY.rimI - NIGHT.rimI) * df;

    if (lights.bloom) lights.bloom.strength = NIGHT.bloom + (DAY.bloom - NIGHT.bloom) * df;
    if (lights.renderer) lights.renderer.toneMappingExposure = NIGHT.exposure + (DAY.exposure - NIGHT.exposure) * df;
  }
}

export const SKY_CONST = { NIGHT, DAY };

const tempCol = new THREE.Color();
const tempCol2 = new THREE.Color();
const tempCol3 = new THREE.Color();
const tempCol4 = new THREE.Color();
