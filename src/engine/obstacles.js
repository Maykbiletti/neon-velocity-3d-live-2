import * as THREE from 'three';
import { curveOffset } from './track.js';

const LANES = [-4.5, 0, 4.5];
const DRONE_COLORS = [0xff2ec4, 0xff3b2f, 0xffb300];
const PICKUP_COLOR = 0x39ff14;
const PICKUP_RING = 0x00f0ff;
const SHIELD_COLOR = 0x00f0ff;
const MAGNET_COLOR = 0xc77dff;
const TRAFFIC_COLORS = [0x2a2a5a, 0x5a1a2a, 0x1a3a4a, 0x4a4a1a, 0x3a3a3a, 0x6a4a1a];

function makeBox(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  return m;
}

export class Obstacles {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.t = 0;
    this.spawnTimer = 1.4;
    this.currentZone = 1;
    this.trafficSpeedMul = 1;
  }

  // ---- Quadcopter-Drohne: Rumpf, 4 Arme, sichtbar drehende Rotoren, Sensor-Auge, Landekufen ----
  createDrone(lane, zone) {
    const g = new THREE.Group();
    const color = DRONE_COLORS[Math.min(Math.max(zone, 1), 3) - 1];

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x181830, metalness: 0.7, roughness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b0b18, metalness: 0.6, roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.54), darkMat);
    body.castShadow = true;
    g.add(body);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 10),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.4 })
    );
    core.position.y = 0.15;
    g.add(core);

    const skidGeo = new THREE.BoxGeometry(0.34, 0.04, 0.08);
    for (const sx of [-0.18, 0.18]) {
      const skid = new THREE.Mesh(skidGeo, darkMat);
      skid.position.set(sx, -0.14, 0);
      g.add(skid);
    }

    const armGeo = new THREE.BoxGeometry(1.55, 0.05, 0.09);
    const bladeGeo = new THREE.BoxGeometry(0.85, 0.015, 0.14);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1c1c30, metalness: 0.5, roughness: 0.6 });
    const hubGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.09, 8);
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x2c2c48, metalness: 0.8, roughness: 0.3 });
    const rotors = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const dx = Math.cos(a) * 0.75;
      const dz = Math.sin(a) * 0.75;
      const arm = new THREE.Mesh(armGeo, frameMat);
      arm.position.set(dx, 0, dz);
      arm.rotation.y = -a;
      g.add(arm);

      const rotor = new THREE.Group();
      rotor.position.set(Math.cos(a) * 1.35, 0.07, Math.sin(a) * 1.35);
      const blade1 = new THREE.Mesh(bladeGeo, bladeMat);
      rotor.add(blade1);
      const blade2 = new THREE.Mesh(bladeGeo, bladeMat);
      blade2.rotation.y = Math.PI / 2;
      rotor.add(blade2);
      g.add(rotor);
      rotors.push(rotor);

      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.set(Math.cos(a) * 1.35, 0.05, Math.sin(a) * 1.35);
      g.add(hub);
    }

    const blink = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f })
    );
    blink.position.y = -0.13;
    g.add(blink);

    g.position.set(lane, 1.1, -330);
    this.scene.add(g);

    return {
      kind: 'drone',
      group: g,
      blink,
      rotors,
      laneX: lane,
      passed: false,
      baseY: 1.1,
      phase: Math.random() * Math.PI * 2,
      bob: 0.35 + Math.random() * 0.3,
      radius: 1.4
    };
  }

  // ---- Verkehrsauto: realistischeres Modell mit Dach, Motorhaube, Rädern, Lichtern ----
  createTraffic(lane) {
    const g = new THREE.Group();
    const bodyColor = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor, metalness: 0.65, roughness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.12
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1226, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.85
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0a0a12, metalness: 0.7, roughness: 0.5 });

    // Unterbau
    const under = makeBox(1.7, 0.28, 3.7, darkMat);
    under.position.y = 0.45;
    g.add(under);

    // Karosserie (leicht gewölbt via 2 Kästen: Unterteil + Dach)
    const body = makeBox(1.72, 0.5, 3.8, bodyMat);
    body.position.set(0, 0.75, 0);
    g.add(body);

    // Motorhaube + Kofferraum leicht abgesetzt
    const hood = makeBox(1.6, 0.08, 1.3, bodyMat);
    hood.position.set(0, 1.02, -1.15);
    g.add(hood);
    const trunk = makeBox(1.6, 0.08, 0.9, bodyMat);
    trunk.position.set(0, 1.02, 1.25);
    g.add(trunk);

    // Glas-Kabine
    const cabin = makeBox(1.5, 0.42, 1.9, glassMat);
    cabin.position.set(0, 1.28, 0.1);
    g.add(cabin);
    const windshield = makeBox(1.46, 0.3, 0.3, glassMat);
    windshield.position.set(0, 1.22, -0.82);
    windshield.rotation.x = -0.3;
    g.add(windshield);
    const rearGlass = makeBox(1.46, 0.28, 0.3, glassMat);
    rearGlass.position.set(0, 1.2, 0.95);
    rearGlass.rotation.x = 0.3;
    g.add(rearGlass);

    // Stoßstangen
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x14141c, metalness: 0.5, roughness: 0.6 });
    const frontB = makeBox(1.78, 0.24, 0.25, bumperMat);
    frontB.position.set(0, 0.58, -1.95);
    g.add(frontB);
    const rearB = makeBox(1.78, 0.24, 0.25, bumperMat);
    rearB.position.set(0, 0.58, 1.95);
    g.add(rearB);

    // Scheinwerfer + Rücklichter
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd8fbff, emissiveIntensity: 2.8 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0x300008, emissive: 0xff2244, emissiveIntensity: 2.0 });
    for (const side of [-0.6, 0.6]) {
      const hl = makeBox(0.42, 0.14, 0.1, hlMat);
      hl.position.set(side, 0.8, -1.9);
      g.add(hl);
      const tl = makeBox(0.44, 0.14, 0.1, tlMat);
      tl.position.set(side, 0.8, 1.9);
      g.add(tl);
    }

    // Räder: Reifen + Felge
    const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16);
    tireGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x07070c, roughness: 0.92 });
    const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 12);
    hubGeo.rotateZ(Math.PI / 2);
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x9aa0ac, metalness: 0.85, roughness: 0.3 });
    for (const [x, z] of [[-0.82, -1.25], [0.82, -1.25], [-0.82, 1.25], [0.82, 1.25]]) {
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.position.set(x, 0.34, z);
      g.add(t);
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.set(x, 0.34, z);
      g.add(hub);
    }

    g.position.set(lane, 0, -360);
    this.scene.add(g);

    const speedFactor = 0.32 + Math.random() * 0.28;
    return {
      kind: 'traffic',
      group: g,
      tlMat,
      radius: 1.5,
      speedFactor,
      baseSpeedFactor: speedFactor,
      laneX: lane,
      laneTarget: lane,
      lateralSpeed: 2.4 + Math.random() * 1.6,
      laneTimer: 4 + Math.random() * 6,
      brakeTimer: 0,
      braking: false,
      passed: false,
      phase: Math.random() * Math.PI * 2
    };
  }

  // ---- Strassensperre: faehrt seitlich ueber die Fahrbahn ----
  createBarrier() {
    const g = new THREE.Group();
    const barMat = new THREE.MeshStandardMaterial({ color: 0x1a0d0d, emissive: 0xcc2222, emissiveIntensity: 1.2 });
    const bar = makeBox(3.2, 0.3, 0.35, barMat);
    bar.position.y = 0.75;
    g.add(bar);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x14141f, metalness: 0.7, roughness: 0.4 });
    for (const sx of [-1.3, 1.3]) {
      const leg = makeBox(0.18, 0.75, 0.4, legMat);
      leg.position.set(sx, 0.37, 0);
      g.add(leg);
    }
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xffb300 });
    const warn = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), warnMat);
    warn.position.y = 1.0;
    g.add(warn);

    const lane = this.pickLane();
    g.position.set(lane, 0, -330);
    this.scene.add(g);

    return {
      kind: 'barrier',
      group: g,
      warn,
      laneX: lane,
      vx: (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 1.8),
      passed: false,
      radius: 1.7
    };
  }

  // ---- Pendelarm: schwingt ueber die Fahrbahn ----
  createPendulum() {
    const g = new THREE.Group();
    const side = Math.random() < 0.5 ? -1 : 1;
    const pivotX = side * 9.6;

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x220a0a, emissive: 0xff2244, emissiveIntensity: 2.6, metalness: 0.3, roughness: 0.4 })
    );
    arm.position.set(0, 0.95, -6);
    g.add(arm);

    const pivot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: 0x101018, metalness: 0.8, roughness: 0.35 })
    );
    pivot.position.y = 0.9;
    g.add(pivot);

    const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
    light.position.set(0, 1.0, -12);
    g.add(light);

    g.position.set(pivotX, 0, -330);
    this.scene.add(g);

    return {
      kind: 'pendulum',
      group: g,
      light,
      pivotX,
      armLen: 12,
      angle: 0,
      speed: 1.5 + Math.random() * 0.9,
      amp: 1.05 + Math.random() * 0.2,
      phase: Math.random() * Math.PI * 2,
      passed: false
    };
  }

  // ---- Verfolger-Drohne: steuert aktiv auf den Spieler zu ----
  createChaser() {
    const it = this.createDrone(this.pickLane(), this.currentZone);
    it.kind = 'chaser';
    it.radius = 1.4;
    const extra = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.06, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff2244, emissiveIntensity: 2.4 })
    );
    extra.rotation.x = Math.PI / 2;
    extra.position.y = 0.5;
    it.group.add(extra);
    return it;
  }

  // ---- Eis-/Oel-Fleck: Gripverlust statt Voll-Crash ----
  createSlick() {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 20),
      new THREE.MeshStandardMaterial({ color: 0x0b0b14, roughness: 1, metalness: 0, transparent: true, opacity: 0.9 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    g.add(disc);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.07, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x2266ff, emissive: 0x2266ff, emissiveIntensity: 1.6 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);

    const lane = this.pickLane();
    g.position.set(lane, 0, -330);
    this.scene.add(g);

    return { kind: 'slick', group: g, ring, laneX: lane, radius: 2.2 };
  }

  // ---- Laser-Gate: Reihe roter Strahlen mit einer Luecke ----
  createLaserGate() {
    const g = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x14141f, metalness: 0.8, roughness: 0.35 });
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x33000a, emissive: 0xff2244, emissiveIntensity: 2.4 });
    for (const sx of [-1, 1]) {
      const pillar = makeBox(0.5, 3.2, 0.5, pillarMat);
      pillar.position.set(sx * 9.1, 1.6, 0);
      g.add(pillar);
    }
    const top = makeBox(18.7, 0.25, 0.4, pillarMat);
    top.position.y = 3.2;
    g.add(top);

    const freeCount = this.currentZone === 1 ? 2 : 1;
    const freeLanes = this.pickFreeLanes(freeCount);
    const beams = [];
    for (const lane of LANES) {
      if (freeLanes.includes(lane)) continue;
      const b = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.16, 0.5), beamMat);
      b.position.set(lane, 0.95, 0);
      g.add(b);
      beams.push({ min: lane - 1.55, max: lane + 1.55 });
    }

    g.position.set(0, 0, -330);
    this.scene.add(g);

    return { kind: 'laser', group: g, beams, beamMat, laneX: 0, passed: false };
  }

  createPickup(lane, zOffset) {
    const g = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: PICKUP_COLOR, emissive: PICKUP_COLOR, emissiveIntensity: 2 })
    );
    g.add(core);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.06, 8, 24),
      new THREE.MeshStandardMaterial({ color: PICKUP_RING, emissive: PICKUP_RING, emissiveIntensity: 1.6 })
    );
    ring.rotation.x = Math.PI / 2.4;
    g.add(ring);

    g.position.set(lane, 0.85, -330 + (zOffset || 0));
    this.scene.add(g);

    return { kind: 'pickup', group: g, ring, core, laneX: lane, radius: 1.2 };
  }

  createPowerup(kind, lane, zOffset) {
    const g = new THREE.Group();
    const color = kind === 'shield' ? SHIELD_COLOR : MAGNET_COLOR;

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.5, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 })
    );
    g.add(core);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.06, 8, 24),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6 })
    );
    ring.rotation.x = Math.PI / 2.4;
    g.add(ring);

    g.position.set(lane, 0.9, -330 + (zOffset || 0));
    this.scene.add(g);

    return { kind, group: g, ring, core, laneX: lane, radius: 1.2 };
  }

  reset() {
    for (const it of this.items.slice()) this.remove(it);
    this.items = [];
    this.t = 0;
    this.spawnTimer = 1.4;
  }

  armCoverage(it) {
    const tip = it.armLen * Math.sin(it.angle);
    return {
      min: Math.min(it.pivotX, it.pivotX - tip),
      max: Math.max(it.pivotX, it.pivotX - tip)
    };
  }

  // Welt-x eines Items = relative Spur + Kurvenversatz an seiner z-Position
  applyCurve(it, wd) {
    if (it.laneX === undefined) return;
    const off = curveOffset(wd - it.group.position.z);
    it.group.position.x = it.laneX + off;
  }

  update(delta, car, zone, difficulty, speed, magnetActive, isDay, wd) {
    this.t += delta;
    this.currentZone = zone;
    const move = Math.max(speed, 4) * delta;
    let nearMisses = 0;
    const carWx = car.group ? car.group.position.x : car.x;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];

      if (it.kind === 'traffic') {
        it.group.position.z += move * it.speedFactor;

        it.laneTimer -= delta;
        if (it.laneTimer <= 0 && it.brakeTimer <= 0) {
          const options = LANES.filter((l) => l !== it.laneTarget);
          it.laneTarget = options[Math.floor(Math.random() * options.length)];
          it.laneTimer = 5 + Math.random() * 6;
        }
        const ddx = it.laneTarget - it.laneX;
        const lateral = Math.sign(ddx) * Math.min(Math.abs(ddx), it.lateralSpeed * delta);
        it.laneX += lateral;
        it.group.rotation.y = -lateral * 3.2;

        if (it.brakeTimer > 0) {
          it.brakeTimer -= delta;
          it.speedFactor = it.baseSpeedFactor * 0.35;
          it.braking = true;
        } else {
          it.speedFactor = it.baseSpeedFactor;
          it.braking = false;
          if (Math.random() < delta * 0.06) {
            it.brakeTimer = 1.2 + Math.random() * 1.6;
            it.speedFactor = it.baseSpeedFactor * 0.3;
          }
        }
        it.tlMat.emissiveIntensity = it.braking ? 4.2 : 2.0;
        this.applyCurve(it, wd);

        if (!it.passed && it.group.position.z > 0.9) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - carWx);
          if (dx < 3.6 && dx >= it.radius) nearMisses++;
        }
      } else if (it.kind === 'drone') {
        it.group.position.z += move;
        it.group.position.y = it.baseY + Math.sin(this.t * 2.2 + it.phase) * it.bob;
        if (it.vx !== 0) {
          it.laneX += it.vx * delta;
          if (it.laneX > 6.2) it.vx = -Math.abs(it.vx);
          if (it.laneX < -6.2) it.vx = Math.abs(it.vx);
        }
        this.applyCurve(it, wd);
        it.group.rotation.y += delta * 1.5;
        if (it.rotors) for (const r of it.rotors) r.rotation.y += delta * 42;
        it.blink.material.color.setHex(Math.sin(this.t * 6) > 0 ? 0xff3b2f : 0x220000);

        if (!it.passed && it.group.position.z > 0.6) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - carWx);
          if (dx < 3.4 && dx >= it.radius) nearMisses++;
        }
      } else if (it.kind === 'chaser') {
        it.group.position.z += move * 1.12;
        if (!it.passed) {
          const dx = carWx - it.group.position.x;
          const maxStep = 3.2 * delta;
          it.laneX += Math.max(-maxStep, Math.min(maxStep, dx));
        }
        this.applyCurve(it, wd);
        it.group.position.y = it.baseY + Math.sin(this.t * 2.6 + it.phase) * 0.3;
        it.group.rotation.y += delta * 2.2;
        if (it.rotors) for (const r of it.rotors) r.rotation.y += delta * 42;
        it.blink.material.color.setHex(Math.sin(this.t * 6) > 0 ? 0xff3b2f : 0x220000);

        if (!it.passed && it.group.position.z > 0.8) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - carWx);
          if (dx < 3.2 && dx >= it.radius) nearMisses++;
        }
      } else if (it.kind === 'barrier') {
        it.group.position.z += move;
        it.laneX += it.vx * delta;
        if (it.laneX > 6.4) it.vx = -Math.abs(it.vx);
        if (it.laneX < -6.4) it.vx = Math.abs(it.vx);
        this.applyCurve(it, wd);
        it.warn.material.color.setHex(Math.sin(this.t * 7) > 0 ? 0xffb300 : 0x441100);

        if (!it.passed && it.group.position.z > 0.8) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - carWx);
          if (dx < 3.6 && dx >= it.radius) nearMisses++;
        }
      } else if (it.kind === 'pendulum') {
        it.group.position.z += move;
        it.angle = Math.sin(this.t * it.speed + it.phase) * it.amp;
        it.group.rotation.y = it.angle;
        const off = curveOffset(wd - it.group.position.z);
        it.group.position.x = it.pivotX + off;
        it.light.material.color.setHex(Math.sin(this.t * 8) > 0 ? 0xff3b2f : 0x550000);

        if (!it.passed && it.group.position.z > 0.8) {
          it.passed = true;
          const cov = this.armCoverage(it);
          if (!(carWx >= cov.min + off && carWx <= cov.max + off)) {
            const d = Math.min(Math.abs(carWx - (cov.min + off)), Math.abs(carWx - (cov.max + off)));
            if (d < 1.2) nearMisses++;
          }
        }
      } else if (it.kind === 'laser') {
        it.group.position.z += move;
        it.beamMat.emissiveIntensity = 2.2 + Math.sin(this.t * 10) * 0.8;
        this.applyCurve(it, wd);

        if (!it.passed && it.group.position.z > 0.8) {
          it.passed = true;
          const off = curveOffset(wd - it.group.position.z);
          let best = 1e9;
          for (const b of it.beams) {
            best = Math.min(best, Math.abs(carWx - (b.min + off)), Math.abs(carWx - (b.max + off)));
          }
          if (best < 1.15) nearMisses++;
        }
      } else if (it.kind === 'slick') {
        it.group.position.z += move;
        it.ring.rotation.z += delta * 1.4;
        this.applyCurve(it, wd);
      } else {
        it.group.position.z += move;
        this.applyCurve(it, wd);
        it.group.rotation.y += delta * 2.2;
        it.ring.rotation.z += delta * 1.6;

        if (magnetActive && it.group.position.z < 45) {
          const k = Math.min(1, delta * 5);
          it.laneX += (carWx - it.group.position.x) * k;
          this.applyCurve(it, wd);
        }
      }

      if (it.group.position.z > 28) this.remove(it);
    }

    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0) {
      this.spawn(zone, difficulty, isDay);
      const gap = [0, 185, 150, 120][zone] * (difficulty === 3 ? 0.88 : difficulty === 2 ? 0.95 : 1);
      this.spawnTimer = gap / Math.max(speed, 8);
    }

    return { nearMisses };
  }

  spawn(zone, difficulty, isDay) {
    const r = Math.random();
    const trafficChance = isDay ? [0, 0.34, 0.4, 0.44][zone] : [0, 0.18, 0.26, 0.32][zone];

    if (r < trafficChance) {
      this.addTraffic();
      return;
    }

    const r2 = (r - trafficChance) / (1 - trafficChance);
    if (zone === 1) {
      if (isDay) {
        if (r2 < 0.3) this.addBarrier();
        else if (r2 < 0.5) this.addSlick();
        else if (r2 < 0.68) this.addPickup();
        else if (r2 < 0.78) this.addPowerup('shield');
        else if (r2 < 0.86) this.addPowerup('magnet');
        else this.addDrone();
      } else {
        if (r2 < 0.4) this.addDrone();
        else if (r2 < 0.56) this.addPickup();
        else if (r2 < 0.66) this.addPowerup('shield');
        else if (r2 < 0.76) this.addPowerup('magnet');
        else this.addDronePair();
      }
    } else if (zone === 2) {
      if (isDay) {
        if (r2 < 0.26) this.addBarrier();
        else if (r2 < 0.42) this.addSlick();
        else if (r2 < 0.56) this.addDrone();
        else if (r2 < 0.68) this.addPickup();
        else if (r2 < 0.76) this.addPowerup('shield');
        else if (r2 < 0.84) this.addPowerup('magnet');
        else this.addPendulum();
      } else {
        if (r2 < 0.28) this.addDrone();
        else if (r2 < 0.44) this.addDronePair();
        else if (r2 < 0.56) this.addMovingDrone();
        else if (r2 < 0.66) this.addChaser();
        else if (r2 < 0.74) this.addPendulum();
        else if (r2 < 0.82) this.addPickup();
        else if (r2 < 0.9) this.addPowerup('shield');
        else this.addPowerup('magnet');
      }
    } else {
      if (isDay) {
        if (r2 < 0.22) this.addBarrier();
        else if (r2 < 0.36) this.addSlick();
        else if (r2 < 0.48) this.addDronePair();
        else if (r2 < 0.58) this.addChaser();
        else if (r2 < 0.66) this.addLaserGate();
        else if (r2 < 0.76) this.addPickup();
        else if (r2 < 0.84) this.addPowerup('shield');
        else if (r2 < 0.92) this.addPowerup('magnet');
        else this.addPendulum();
      } else {
        if (r2 < 0.24) this.addDronePair();
        else if (r2 < 0.38) this.addDrone();
        else if (r2 < 0.5) this.addMovingDrone();
        else if (r2 < 0.6) this.addChaser();
        else if (r2 < 0.68) this.addLaserGate();
        else if (r2 < 0.76) this.addPendulum();
        else if (r2 < 0.84) this.addPickup();
        else if (r2 < 0.92) this.addPowerup('shield');
        else this.addPowerup('magnet');
      }
    }
  }

  pickLane() {
    return LANES[Math.floor(Math.random() * LANES.length)];
  }

  pickFreeLanes(count) {
    const shuffled = [...LANES].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  addDrone() {
    this.items.push(this.createDrone(this.pickLane(), this.currentZone));
  }

  addTraffic() {
    const lane = this.pickLane();
    this.items.push(this.createTraffic(lane));
    if (Math.random() < 0.4) {
      const other = LANES.filter((l) => l !== lane);
      this.items.push(this.createTraffic(other[Math.floor(Math.random() * other.length)]));
    }
  }

  addBarrier() {
    this.items.push(this.createBarrier());
  }

  addPendulum() {
    this.items.push(this.createPendulum());
  }

  addChaser() {
    this.items.push(this.createChaser());
  }

  addSlick() {
    this.items.push(this.createSlick());
  }

  addLaserGate() {
    this.items.push(this.createLaserGate());
  }

  addMovingDrone() {
    const it = this.createDrone(this.pickLane(), this.currentZone);
    it.vx = (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 1.6);
    this.items.push(it);
  }

  addDronePair() {
    const lanes = this.pickFreeLanes(2);
    for (const lane of lanes) this.items.push(this.createDrone(lane, this.currentZone));
  }

  addDronePairWithPickup() {
    const free = this.pickFreeLanes(1)[0];
    this.items.push(this.createDrone(this.pickLane(), this.currentZone));
    this.items.push(this.createDrone(this.pickLane(), this.currentZone));
    this.items.push(this.createPickup(free, 0));
  }

  addPickup() {
    this.items.push(this.createPickup(this.pickLane(), 0));
  }

  addPickupRow() {
    const lanes = [...LANES].sort(() => Math.random() - 0.5);
    lanes.forEach((lane, idx) => {
      this.items.push(this.createPickup(lane, idx * -14));
    });
  }

  addPowerup(kind) {
    this.items.push(this.createPowerup(kind, this.pickLane(), 0));
  }

  checkCollisions(car, opts, wd) {
    const shield = !!(opts && opts.shield);
    const wdC = wd || 0;
    let hit = null;
    let shieldBreak = false;
    let collected = 0;
    let gotShield = false;
    let gotMagnet = false;
    let slick = false;

    const carWx = car.group ? car.group.position.x : car.x;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const dx = Math.abs(it.group.position.x - carWx);
      const dz = Math.abs(it.group.position.z);

      if (it.kind === 'slick') {
        if (dx < 2.4 && dz < 2.0) {
          slick = true;
          this.remove(it);
        }
        continue;
      }

      if (it.kind === 'pendulum') {
        if (dz > 1.7) continue;
        const off = curveOffset(wdC - it.group.position.z);
        const cov = this.armCoverage(it);
        if (carWx >= cov.min + off - 0.3 && carWx <= cov.max + off + 0.3) {
          if (shield) {
            shieldBreak = true;
            this.remove(it);
          } else {
            hit = it;
            break;
          }
        }
        continue;
      }

      if (it.kind === 'laser') {
        if (dz > 1.5) continue;
        const off = curveOffset(wdC - it.group.position.z);
        const inside = it.beams.some((b) => carWx > b.min + off && carWx < b.max + off);
        if (inside) {
          if (shield) {
            shieldBreak = true;
            this.remove(it);
          } else {
            hit = it;
            break;
          }
        }
        continue;
      }

      const dzLimit = it.kind === 'drone' ? 2.4 : it.kind === 'traffic' ? 2.6 : it.kind === 'barrier' ? 2.4 : it.kind === 'chaser' ? 2.4 : 2.6;
      if (dx < it.radius && dz < dzLimit) {
        if (it.kind === 'drone' || it.kind === 'traffic' || it.kind === 'barrier' || it.kind === 'chaser') {
          if (shield) {
            shieldBreak = true;
            this.remove(it);
          } else {
            hit = it;
            break;
          }
        } else if (it.kind === 'pickup') {
          this.remove(it);
          collected++;
        } else if (it.kind === 'shield') {
          this.remove(it);
          gotShield = true;
        } else if (it.kind === 'magnet') {
          this.remove(it);
          gotMagnet = true;
        }
      }
    }

    return { hit, shieldBreak, collected, gotShield, gotMagnet, slick };
  }

  remove(it) {
    this.scene.remove(it.group);
    it.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    const idx = this.items.indexOf(it);
    if (idx !== -1) this.items.splice(idx, 1);
  }
}
