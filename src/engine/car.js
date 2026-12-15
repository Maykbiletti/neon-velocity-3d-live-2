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
    // ---- Karosserie: geschwungenes Sportwagen-Profil ----
    // Profil in XY (x = Laenge, y = Hoehe), extrudiert und gedreht:
    // Vorne = -Z, Laenge 4.2, Breite 1.86, Hoehe ~1.0
    const profile = new THREE.Shape();
    profile.moveTo(0.0, 0.24);
    profile.quadraticCurveTo(0.02, 0.64, 0.55, 0.62);   // Nase
    profile.quadraticCurveTo(0.98, 0.6, 1.35, 0.58);    // Haube
    profile.quadraticCurveTo(1.75, 0.97, 2.3, 0.99);    // Windschutzscheibe
    profile.lineTo(2.72, 0.99);                          // Dach
    profile.quadraticCurveTo(3.18, 0.96, 3.42, 0.8);     // Fastback
    profile.quadraticCurveTo(3.78, 0.7, 4.02, 0.66);     // Heckdeck
    profile.lineTo(4.2, 0.6);                            // Heckspoilerkante
    profile.lineTo(4.2, 0.2);                            // Heck unten
    profile.lineTo(0.0, 0.2);                            // Unterboden
    profile.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(profile, {
      depth: 1.86,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 24
    });
    bodyGeo.rotateY(-Math.PI / 2);
    bodyGeo.translate(0.93, 0, -2.1);

    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x151140,
      metalness: 0.55,
      roughness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.2
    });
    const body = new THREE.Mesh(bodyGeo, this.bodyMat);
    body.castShadow = true;
    this.group.add(body);

    // ---- Glas-Kabine + schraege Windschutzscheibe ----
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1226,
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0,
      envMapIntensity: 1.5
    });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.4, 1.95), this.glassMat);
    canopy.position.set(0, 1.19, 0.2);
    this.group.add(canopy);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.34, 0.55), this.glassMat);
    windshield.position.set(0, 1.17, -0.75);
    windshield.rotation.x = -0.5;
    this.group.add(windshield);

    // ---- Neon-Seitenschweller ----
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x001018,
      emissive: 0x00f0ff,
      emissiveIntensity: 2.2
    });
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 3.5), skirtMat);
      skirt.position.set(side * 0.92, 0.36, 0);
      this.group.add(skirt);
    }

    // ---- Frontsplitter ----
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.1, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x0a0a18, metalness: 0.8, roughness: 0.35 })
    );
    splitter.position.set(0, 0.28, -2.05);
    this.group.add(splitter);

    // ---- Scheinwerfer mit sichtbaren Lichtkegeln + Spotlights ----
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd8fbff, emissiveIntensity: 3.2 });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0x9ff8ff,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.1), hlMat);
      hl.position.set(side * 0.55, 0.56, -2.08);
      this.group.add(hl);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 2.4, 12, 1, true), coneMat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(side * 0.55, 0.56, -3.3);
      this.group.add(cone);

      const spot = new THREE.SpotLight(0xbffcff, 45, 60, 0.45, 0.55, 1.6);
      spot.position.set(side * 0.55, 0.65, -2.0);
      spot.target.position.set(side * 0.55, 0.2, -12);
      this.group.add(spot);
      this.group.add(spot.target);
    }

    // ---- Heckleuchten-Band (bremsabhaengig) ----
    this.tailMat = new THREE.MeshStandardMaterial({
      color: 0x300008,
      emissive: 0xff2244,
      emissiveIntensity: 2.6
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.11, 0.08), this.tailMat);
    tail.position.set(0, 0.55, 2.12);
    this.group.add(tail);

    // ---- Diffusor ----
    const diff = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.14, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x0a0a18, metalness: 0.85, roughness: 0.3 })
    );
    diff.position.set(0, 0.28, 2.0);
    this.group.add(diff);

    // ---- Aktiver Heckfluegel ----
    this.wing = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.06, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x1a1533, metalness: 0.85, roughness: 0.25 })
    );
    this.wing.position.set(0, 1.12, 1.35);
    this.group.add(this.wing);
    const strutGeo = new THREE.BoxGeometry(0.08, 0.32, 0.08);
    const strutMat = new THREE.MeshStandardMaterial({ color: 0x2a2450, metalness: 0.75, roughness: 0.35 });
    for (const side of [-0.6, 0.6]) {
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.set(side, 0.95, 1.35);
      this.group.add(strut);
    }

    // ---- Aussenspiegel ----
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x0d0d1a, metalness: 0.7, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.22), mirrorMat);
      arm.position.set(side * 0.86, 0.98, -0.5);
      this.group.add(arm);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.08), mirrorMat);
      mirror.position.set(side * 0.97, 0.98, -0.62);
      this.group.add(mirror);
    }

    // ---- Antenne mit Leuchtspitze ----
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.02, 0.6, 6),
      new THREE.MeshStandardMaterial({ color: 0x222233, metalness: 0.85, roughness: 0.4 })
    );
    antenna.position.set(0, 1.4, 0.35);
    this.group.add(antenna);
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2ec4 })
    );
    tip.position.set(0, 1.72, 0.35);
    this.group.add(tip);

    // ---- Unterboden-Glow + Licht ----
    const glow = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.07, 3.7),
      new THREE.MeshStandardMaterial({ color: 0x00222a, emissive: 0x00f0ff, emissiveIntensity: 2.6 })
    );
    glow.position.y = 0.14;
    this.group.add(glow);
    const underlight = new THREE.PointLight(0x00f0ff, 12, 14, 1.8);
    underlight.position.set(0, 0.3, 0);
    this.group.add(underlight);

    // ---- Raeder: Reifen + Felgenscheibe + Neon-Ring ----
    const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.26, 18);
    tireGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x07070c, roughness: 0.92 });

    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0x0a0a16,
      metalness: 0.9,
      roughness: 0.25,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.6
    });
    const discGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.05, 18);
    discGeo.rotateZ(Math.PI / 2);
    const ringGeo = new THREE.TorusGeometry(0.24, 0.045, 10, 22);
    ringGeo.rotateY(Math.PI / 2);

    const wheelPositions = [[-0.95, 0.42, -1.3], [0.95, 0.42, -1.3], [-0.95, 0.42, 1.3], [0.95, 0.42, 1.3]];
    for (const [x, y, z] of wheelPositions) {
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(tireGeo, tireMat));
      wheel.add(new THREE.Mesh(discGeo, this.rimMat));
      wheel.add(new THREE.Mesh(ringGeo, this.rimMat));
      wheel.position.set(x, y, z);
      this.group.add(wheel);
      this.wheels.push(wheel);
    }

    // ---- Energie-Schild (Bubble) ----
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.05, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0,
        wireframe: true,
        depthWrite: false
      })
    );
    this.shieldMesh.position.y = 0.9;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    this._tmpColor = new THREE.Color();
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
    this.slippery = 0;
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

    // Rutschig (Eis-/Oel-Fleck): Gripverlust + leichte Verlangsamung
    if (this.slippery > 0) {
      this.slippery = Math.max(0, this.slippery - delta);
      this.speed *= 1 - delta * 0.6;
    }

    if (this.boosting) {
      this.boost = Math.max(0, this.boost - delta * 16);
    } else {
      this.boost = Math.min(100, this.boost + delta * 3.5);
    }

    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const speedRatio = Math.min(1, this.speed / this.maxSpeed);

    const driftingNow = (Math.abs(steer) > 0 && speedRatio > 0.55) || this.slippery > 0;
    this.driftFactor += ((driftingNow ? 1 : 0) - this.driftFactor) * Math.min(1, delta * 5);
    this.drifting = this.driftFactor > 0.4;

    let steerPower = 15 * (0.35 + speedRatio * 0.65) * (1 - this.driftFactor * 0.35);
    if (this.slippery > 0) {
      steerPower *= 0.45;
      this.x += (Math.random() - 0.5) * 6 * delta;
    }
    this.x += steer * steerPower * delta;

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

    // Animation: Neigung, Gieren, Nickbewegung
    const lean = 0.18 + this.driftFactor * 0.42;
    this.group.rotation.z = -steer * lean * (0.5 + speedRatio);
    this.group.rotation.y = -steer * 0.07 * (0.4 + speedRatio) - this.driftFactor * steer * 0.06;
    const pitchTarget = input.brake ? 0.05 : -this.speed * 0.0004 - (this.boosting ? 0.03 : 0);
    this.group.rotation.x += (pitchTarget - this.group.rotation.x) * Math.min(1, delta * 4);

    this.group.position.x = this.x;

    // Raeder drehen
    const spin = (this.speed / 0.42) * delta;
    for (const wheel of this.wheels) wheel.rotation.x += spin;

    // Aktiver Heckfluegel: kippt bei Boost nach oben
    const wingTarget = (this.boosting ? 0.22 : 0.05) - this.driftFactor * 0.12;
    this.wing.rotation.x += (wingTarget - this.wing.rotation.x) * Math.min(1, delta * 5);

    // Neon-Felgen: Cyan normal, Magenta bei Boost
    this.rimMat.emissive.lerp(this._tmpColor.setHex(this.boosting ? 0xff2ec4 : 0x00f0ff), Math.min(1, delta * 8));
    this.rimMat.emissiveIntensity += ((this.boosting ? 3.0 : 1.6) - this.rimMat.emissiveIntensity) * Math.min(1, delta * 6);

    // Karosserie glueht bei Boost leicht
    this.bodyMat.emissive.lerp(this._tmpColor.setHex(this.boosting ? 0x005a6e : 0x000000), Math.min(1, delta * 5));
    this.bodyMat.emissiveIntensity = this.boosting ? 0.35 : 0;

    // Hecklicht: heller beim Bremsen
    this.tailMat.emissiveIntensity += ((input.brake ? 4.2 : 2.6) - this.tailMat.emissiveIntensity) * Math.min(1, delta * 8);

    // Schild pulsieren
    if (this.shieldOn) {
      this.shieldMesh.rotation.y += delta * 2;
      this.shieldMesh.rotation.x += delta * 1.2;
      this.shieldMesh.material.opacity = 0.5 + Math.sin(performance.now() * 0.006) * 0.2;
    }

    return this;
  }

  rearPosition() {
    const v = new THREE.Vector3(0, 0.35, 2.15);
    this.group.localToWorld(v);
    return v;
  }
}
