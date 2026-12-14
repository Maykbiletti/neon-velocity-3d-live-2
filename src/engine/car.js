import * as THREE from 'three';

const DIFF_BASE_SPEED = [0, 27, 35, 43];
const ZONE_MULT = [1, 1, 1.22, 1.45];
const HALF_W = 7.2;

export class Car {
  constructor(scene) {
    this.group = new THREE.Group();
    this.wheels = [];
    this.createBody();
    scene.add(this.group);
    this.reset();
  }

  createBody() {
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.5, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x0d0a1f, metalness: 0.85, roughness: 0.3 })
    );
    chassis.position.y = 0.45;
    chassis.castShadow = true;
    this.group.add(chassis);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.55, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x141031, metalness: 0.75, roughness: 0.28 })
    );
    cabin.position.set(0, 0.95, -0.3);
    this.group.add(cabin);

    // Unterboden-Glow (Cyan)
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.08, 4.1),
      new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 2.4 })
    );
    glow.position.y = 0.12;
    this.group.add(glow);

    // Scheinwerfer
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xccfaff, emissive: 0x9ff8ff, emissiveIntensity: 2.6 });
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.16, 0.1), hlMat);
      hl.position.set(side * 0.62, 0.58, -1.92);
      this.group.add(hl);
    }

    // Hecklicht-Balken
    const tlMat = new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff2244, emissiveIntensity: 2 });
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.1), tlMat);
    tl.position.set(0, 0.5, 1.9);
    this.group.add(tl);

    // Heckflügel
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.07, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x1a1533, metalness: 0.8, roughness: 0.3 })
    );
    wing.position.set(0, 1.05, 1.5);
    this.group.add(wing);

    const wingStrutGeo = new THREE.BoxGeometry(0.08, 0.35, 0.08);
    const wingStrutMat = new THREE.MeshStandardMaterial({ color: 0x2a2450, metalness: 0.7, roughness: 0.4 });
    for (const side of [-0.6, 0.6]) {
      const strut = new THREE.Mesh(wingStrutGeo, wingStrutMat);
      strut.position.set(side, 0.88, 1.5);
      this.group.add(strut);
    }

    // Energie-Schild (Bubble, standardmäßig unsichtbar)
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.0, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0,
        wireframe: true,
        depthWrite: false
      })
    );
    this.shieldMesh.position.y = 0.75;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    this.wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14);
    this.wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.9 });
    const wheelPositions = [[-1.0, 0.42, 1.35], [1.0, 0.42, 1.35], [-1.0, 0.42, -1.35], [1.0, 0.42, -1.35]];

    for (const [x, y, z] of wheelPositions) {
      const wheel = new THREE.Mesh(this.wheelGeo, wheelMat);
      wheel.position.set(x, y, z);
      this.group.add(wheel);
      this.wheels.push(wheel);
    }
  }

  reset() {
    this.x = 0;
    this.speed = 0;
    this.maxSpeed = DIFF_BASE_SPEED[1];
    this.boost = 50;
    this.boosting = false;
    this.drifting = false;
    this.wall = false;
    this.driftFactor = 0;
    this.group.position.set(0, 0, 0);
    this.group.rotation.set(0, 0, 0);
    this.setShield(false);
  }

  setShield(on) {
    this.shieldOn = !!on;
    this.shieldMesh.visible = this.shieldOn;
  }

  update(delta, input, zone, difficulty) {
    this.maxSpeed = DIFF_BASE_SPEED[difficulty] * ZONE_MULT[zone];
    this.boosting = input.boost && this.boost > 0.5;

    const gasFactor = input.forward ? 1.1 : 1;
    const target = this.boosting ? this.maxSpeed * 1.42 : this.maxSpeed * gasFactor;
    const accel = this.boosting ? 2.1 : 1.15;
    this.speed += (target - this.speed) * Math.min(1, delta * accel);

    if (input.brake) this.speed *= Math.max(0, 1 - delta * 2.6);

    if (this.boosting) {
      this.boost = Math.max(0, this.boost - delta * 16);
    } else {
      this.boost = Math.min(100, this.boost + delta * 3.5);
    }

    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speedRatio = Math.min(1, this.speed / this.maxSpeed);

    // Drift: bei hoher Geschwindigkeit wird die Quersteuerung träger,
    // dafür wächst der Drift-Faktor (optisch + Grip-Verlust)
    const driftingNow = Math.abs(steer) > 0 && speedRatio > 0.55;
    this.driftFactor += ((driftingNow ? 1 : 0) - this.driftFactor) * Math.min(1, delta * 5);
    this.drifting = this.driftFactor > 0.4;

    const steerPower = 15 * (0.35 + speedRatio * 0.65) * (1 - this.driftFactor * 0.35);
    this.x += steer * steerPower * delta;

    // Begrenzung + Wand-Kollision
    this.wall = false;
    if (this.x > HALF_W) {
      this.x = HALF_W;
      this.wall = true;
    }
    if (this.x < -HALF_W) {
      this.x = -HALF_W;
      this.wall = true;
    }
    if (this.wall) this.speed *= 0.82;

    // Animation: Neigung, Gieren, leichte Nickbewegung
    const lean = 0.18 + this.driftFactor * 0.42;
    this.group.rotation.z = -steer * lean * (0.5 + speedRatio);
    this.group.rotation.y = -steer * 0.07 * (0.4 + speedRatio) - this.driftFactor * steer * 0.06;
    const pitchTarget = input.brake ? 0.05 : -this.speed * 0.0004 - (this.boosting ? 0.03 : 0);
    this.group.rotation.x += (pitchTarget - this.group.rotation.x) * Math.min(1, delta * 4);

    this.group.position.x = this.x;

    const spin = (this.speed / 0.42) * delta;
    for (const wheel of this.wheels) wheel.rotation.x += spin;

    // Schild pulsieren lassen
    if (this.shieldOn) {
      this.shieldMesh.rotation.y += delta * 2;
      this.shieldMesh.rotation.x += delta * 1.2;
      this.shieldMesh.material.opacity = 0.5 + Math.sin(performance.now() * 0.006) * 0.2;
    }

    return this;
  }

  rearPosition() {
    const v = new THREE.Vector3(0, 0.35, 1.7);
    this.group.localToWorld(v);
    return v;
  }
}
