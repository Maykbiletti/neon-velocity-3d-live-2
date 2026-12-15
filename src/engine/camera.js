import * as THREE from 'three';
import { sampleRoad, roadToWorld } from './road.js';

// Verfolgerkamera mit weicher Federung, Kurvenneigung und geschwindigkeits-
// abhaengigem Sichtfeld. Die Kamera haengt nicht starr am Auto, sondern folgt
// mit Traegheit; in Kurven schwenkt sie leicht mit und neigt sich mit.
//
// Modi:
//   chase   – Verfolger (Standard)
//   cockpit – Motorhauben-Perspektive
//   menu    – langsame Drehung ums Auto (Fahrzeugvorschau)

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 5, 10);
    this.look = new THREE.Vector3(0, 1.2, -10);
    this.lookVel = new THREE.Vector3();
    this.fov = 68;
    this.baseFov = 68;

    // Feder-Parameter
    this.offsetBack = 8.6;
    this.offsetHeight = 3.35;
    this.offsetSide = 0.0;
    this.stiffness = 34;
    this.damping = 11;
    this.lookStiffness = 42;

    this.roll = 0;
    this.mode = 'chase';
    this.orbit = 0;
    this.shakeAmp = 0;
    this.shakeDecay = 3.4;
    this.speedRatio = 0;
    this.invertLook = 0.6;   // wie stark die Kamera in Kurven mitschwenkt
    this.reducedMotion = false;
    this.curveLean = 0;
  }

  setMode(mode) {
    this.mode = mode;
  }

  addShake(amount) {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  snapTo(car) {
    const p = roadToWorld(car.s, car.lat, 0, camScratch);
    const h = p.h;
    const sin = Math.sin(h);
    const cos = Math.cos(h);
    // hinter dem Auto (in Fahrtrichtung -z; hinter = +z)
    this.pos.set(
      p.x - sin * -this.offsetBack + cos * this.offsetSide,
      p.y + this.offsetHeight,
      p.z - cos * -this.offsetBack - sin * this.offsetSide
    );
    this.look.set(p.x - sin * -14, p.y + 1.2, p.z - cos * -14);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  // Menue-Ansicht: langsame Drehung um das Fahrzeug
  updateMenu(delta, car) {
    this.orbit += delta * 0.35;
    const p = roadToWorld(car.s, car.lat, 0, camScratch);
    const radius = 6.4;
    const angle = this.orbit;
    this.pos.set(
      p.x + Math.sin(angle) * radius,
      p.y + 1.9 + Math.sin(angle * 0.7) * 0.35,
      p.z + Math.cos(angle) * radius
    );
    this.camera.position.lerp(this.pos, Math.min(1, delta * 3));
    this.look.lerp(new THREE.Vector3(p.x, p.y + 0.85, p.z), Math.min(1, delta * 4));
    this.camera.lookAt(this.look);
    this.fov += (46 - this.fov) * Math.min(1, delta * 3);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);
  }

  update(delta, car, boosting) {
    const p = roadToWorld(car.s, car.lat, 0, camScratch);
    const h = p.h;
    const yaw = h + car.psi * 0.55;          // Kamera folgt der Fahrzeugrichtung gedaempft
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);

    // Geschwindigkeitsabhaengiges Sichtfeld
    const maxSpeed = car.maxSpeed || 70;
    const ratio = Math.min(1.35, car.speed / maxSpeed);
    this.speedRatio += (ratio - this.speedRatio) * Math.min(1, delta * 1.8);

    // Zielposition: hinter und ueber dem Auto; in Kurven leicht nach aussen
    const lateralDrift = Math.max(-2.4, Math.min(2.4, car.lateralG * 0.9 + car.psi * 1.6));
    const back = this.offsetBack + this.speedRatio * 1.5;
    const height = this.offsetHeight + this.speedRatio * 0.25;
    const targetX = p.x - sin * -back + cos * (lateralDrift * this.invertLook);
    const targetZ = p.z - cos * -back - sin * (lateralDrift * this.invertLook);
    const targetY = p.y + height;

    // Feder-Daempfer (Feder-Masse, kritisch gedaempft).
    // In Substeps rechnen und den Rueckstand begrenzen: bei 2 Bildern/s wuerde
    // ein Euler-Schritt mit 0.5 s die Feder aufschwingen lassen und das Auto
    // aus dem Bild katapultieren (gemessen beim Boost).
    const kp = this.stiffness;
    const kd = this.damping;
    this.vel = this.vel || new THREE.Vector3();
    const total = Math.min(delta, 0.5);
    const H = 1 / 120;
    const n = Math.max(1, Math.ceil(total / H));
    const step = total / n;
    for (let i = 0; i < n; i++) {
      this.vel.x += ((targetX - this.pos.x) * kp - this.vel.x * kd) * step;
      this.vel.y += ((targetY - this.pos.y) * kp - this.vel.y * kd) * step;
      this.vel.z += ((targetZ - this.pos.z) * kp - this.vel.z * kd) * step;
      this.pos.x += this.vel.x * step;
      this.pos.y += this.vel.y * step;
      this.pos.z += this.vel.z * step;
    }
    // Notbremse: reisst der Rueckstand ab, setzt die Kamera direkt hinter das Auto
    const gapX = targetX - this.pos.x;
    const gapZ = targetZ - this.pos.z;
    if (gapX * gapX + gapZ * gapZ > 400) {
      this.pos.set(targetX, targetY, targetZ);
      this.vel.set(0, 0, 0);
    }
    // Nick- und Wankbewegung des Aufhaengungssystems begrenzen
    this.pos.y = Math.max(p.y + 0.8, this.pos.y);

    // Blickziel: vor dem Auto, etwas hoeher, folgt der Kurve
    const aheadS = car.s + 22;
    const ahead = roadToWorld(aheadS, car.lat * 0.55, 0, camScratch2);
    const lookTargetX = ahead.x;
    const lookTargetY = ahead.y + 1.35;
    const lookTargetZ = ahead.z;
    const lk = Math.min(1, delta * this.lookStiffness);
    this.look.x += (lookTargetX - this.look.x) * lk;
    this.look.y += (lookTargetY - this.look.y) * lk;
    this.look.z += (lookTargetZ - this.look.z) * lk;

    // Kamera-Shake (Tempo, Boost, Aufprall)
    let ox = 0, oy = 0, oz = 0;
    if (this.shakeAmp > 0.002) {
      ox = (Math.random() - 0.5) * this.shakeAmp;
      oy = (Math.random() - 0.5) * this.shakeAmp * 0.6;
      oz = (Math.random() - 0.5) * this.shakeAmp * 0.4;
      this.shakeAmp *= Math.exp(-this.shakeDecay * delta);
    }
    // Grundvibration bei hohem Tempo (dezent)
    const vib = this.reducedMotion ? 0 : this.speedRatio * 0.012 * (car.speed / maxSpeed);
    oy += Math.sin(performance.now() * 0.03) * vib;

    this.camera.position.set(this.pos.x + ox, this.pos.y + oy, this.pos.z + oz);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.look);

    // Kurvenneigung: Kamera rollt leicht mit der Kurve
    const bankTarget = Math.max(-0.085, Math.min(0.085, p.banking * 0.8 + car.lateralG * 0.028));
    this.curveLean += (bankTarget - this.curveLean) * Math.min(1, delta * 3.5);
    this.camera.rotateZ(-this.curveLean);

    // Sichtfeld
    const targetFov = this.baseFov + this.speedRatio * 13 + (boosting ? 8 : 0);
    this.fov += (targetFov - this.fov) * Math.min(1, delta * 4);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }
}

const camScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
const camScratch2 = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
