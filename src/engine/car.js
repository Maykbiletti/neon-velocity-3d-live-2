import * as THREE from 'three';
import { buildCarModel, MODELS } from './carModel.js';
import { VehiclePhysics } from './physics.js';
import { VEHICLES, PAINTS } from './vehicleSpecs.js';
import { sampleRoad, roadToWorld, DRIVE_MIN, DRIVE_MAX } from './road.js';

// Spielerfahrzeug: verbindet Physikmodell und 3D-Modell.
// Die Physik rechnet in Streckenkoordinaten (s, lat, psi) und Weltgeschwindigkeit;
// hier wird daraus die 3D-Pose (Position, Gierwinkel, Neigung, Radstellung).

const NIGHT_TAIL = 2.4;
const BRAKE_TAIL = 5.2;

export class Car {
  constructor(scene, modelId, paintId) {
    this.scene = scene;
    this.modelId = MODELS[modelId] ? modelId : 'phantom';
    this.paintId = PAINTS[paintId] ? paintId : 'blue';
    this.spec = VEHICLES[this.modelId];
    this.physics = new VehiclePhysics(this.spec);
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.build();
    this.syncPose();
  }

  build() {
    const paint = PAINTS[this.paintId].color;
    const built = buildCarModel(this.modelId, paint);
    this.model = built;
    this.cfg = built.cfg;
    this.wheels = built.wheels;
    this.parts = built.parts;
    this.group.add(built.group);
  }

  // Modell im Menue wechseln (Fahrzeug oder Farbe)
  setModel(modelId, paintId) {
    this.dispose();
    this.modelId = MODELS[modelId] ? modelId : 'phantom';
    this.paintId = PAINTS[paintId] ? paintId : 'blue';
    this.spec = VEHICLES[this.modelId];
    this.physics.setSpec(this.spec);
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    this.build();
    this.syncPose();
  }

  // Nur die Lackfarbe wechseln (ohne Neuaufbau)
  setPaint(paintId) {
    if (!PAINTS[paintId]) return;
    this.paintId = paintId;
    this.model.bodyMat.color.setHex(PAINTS[paintId].color);
  }

  dispose() {
    if (!this.model) return;
    this.model.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    this.model.group.removeFromParent();
    this.model = null;
  }

  reset(s = 0, lat = 6.1) {
    this.physics.reset(s, lat);
    this.impactCooldown = 0;
    this.setShield(false);
    this.syncPose();
  }

  // ---------- Getter fuer die Spiellogik ----------
  get s() { return this.physics.s; }
  get lat() { return this.physics.lat; }
  get speed() { return this.physics.speed; }
  get speedKmh() { return this.physics.speedKmh; }
  get boost() { return this.physics.boost; }
  set boost(v) { this.physics.boost = v; }
  get boosting() { return this.physics.boosting; }
  get drifting() { return this.physics.drifting; }
  get braking() { return this.physics.braking; }
  get steer() { return this.physics.steer; }
  get psi() { return this.physics.psi; }
  get wall() { return this.physics.wall; }
  get impact() { return this.physics.impact; }
  get wheelSpin() { return this.physics.wheelSpin; }
  get lockup() { return this.physics.lockup; }
  get lateralG() { return this.physics.lateralG; }
  get longG() { return this.physics.longG; }
  get maxSpeed() { return this.spec.vmax; }

  setShield(on) {
    this.shieldOn = !!on;
    if (this.parts && this.parts.shieldMesh) this.parts.shieldMesh.visible = this.shieldOn;
  }

  // Physik-Schritt + Optik
  update(delta, input) {
    this.physics.step(delta, input);
    this.syncPose(delta);
    return this;
  }

  // Nur Optik aktualisieren (auch im Menue/Idle)
  syncPose(delta) {
    const ph = this.physics;
    const p = roadToWorld(ph.s, ph.lat, 0, poseScratch);
    this.group.position.set(p.x, p.y, p.z);
    // Gierwinkel: Streckenrichtung + Fahrzeug-Gierwinkel.
    // Modell schaut nach -z; Strecken-Heading h dreht die Fahrbahn.
    this.group.rotation.set(0, p.h + ph.psi, 0);
    // Nick- und Wankbewegung: Steigung, Bremsen, Querbeschleunigung
    const d = delta || 0.016;
    const targetPitch = -p.slope * 0.9 + Math.max(-0.04, Math.min(0.04, -ph.longG * 0.0035));
    const targetRoll = Math.max(-0.07, Math.min(0.07, ph.lateralG * 0.035 + p.banking * 0.4));
    this.group.rotation.x += (targetPitch - this.group.rotation.x) * Math.min(1, d * 7);
    this.group.rotation.z += (targetRoll - this.group.rotation.z) * Math.min(1, d * 7);

    // Raeder: drehen und vorn lenken
    if (this.wheels) {
      const spin = ph.wheelAngle;
      for (let i = 0; i < this.wheels.length; i++) {
        const w = this.wheels[i];
        w.rotation.x = spin;
        if (i < 2) w.rotation.y = ph.steer * 0.85;
      }
    }

    // Heckfluegel: klappt bei Boost und Drift
    if (this.parts && this.parts.wing) {
      const target = (ph.boosting ? 0.24 : 0.05) - (ph.drifting ? 0.1 : 0);
      this.parts.wing.rotation.x += (target - this.parts.wing.rotation.x) * Math.min(1, d * 6);
    }

    // Ruecklichter: Bremsen hell
    if (this.parts) {
      const tm = this.parts.tailMat;
      const target = ph.braking ? BRAKE_TAIL : NIGHT_TAIL;
      tm.emissiveIntensity += (target - tm.emissiveIntensity) * Math.min(1, d * 12);

      // Felgen: Neon je nach Boost / Drift
      const rim = this.parts.rimMat;
      const boostK = ph.boosting ? 1 : 0;
      rim.emissive.setHex(boostK ? 0xff2ec4 : ph.drifting ? 0xffb300 : 0x00f0ff);
      rim.emissiveIntensity += ((boostK ? 3.0 : ph.drifting ? 2.2 : 1.2) - rim.emissiveIntensity) * Math.min(1, d * 8);

      // Karosserie glüht bei Boost leicht
      this.model.bodyMat.emissive.setHex(boostK ? 0x0a2a33 : 0x000000);
      this.model.bodyMat.emissiveIntensity += ((boostK ? 0.4 : 0) - this.model.bodyMat.emissiveIntensity) * Math.min(1, d * 5);

      // Unterboden-Glow
      if (this.parts.underlight) this.parts.underlight.intensity = 10 + boostK * 6;

      // Schild pulsieren
      if (this.shieldOn && this.parts.shieldMesh) {
        const sm = this.parts.shieldMesh;
        sm.rotation.y += d * 2;
        sm.rotation.x += d * 1.2;
        sm.material.opacity = 0.45 + Math.sin(performance.now() * 0.006) * 0.18;
      }
    }
  }

  // Weltposition des Hecks (fuer Partikel)
  rearPosition() {
    const v = new THREE.Vector3(0, 0.35, 2.15);
    this.group.localToWorld(v);
    return v;
  }

  // Reifenkontaktpunkte fuer Rauch (hinten links/rechts)
  rearWheelPositions() {
    const cfg = this.cfg;
    const out = [];
    for (const side of [-1, 1]) {
      const v = new THREE.Vector3(side * cfg.trackHalf, 0.15, cfg.wheelZ);
      this.group.localToWorld(v);
      out.push(v);
    }
    return out;
  }
}

const poseScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
