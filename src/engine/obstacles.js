import * as THREE from 'three';

const LANES = [-4.5, 0, 4.5];
const DRONE_COLORS = [0xff2ec4, 0xff3b2f, 0xffb300];
const PICKUP_COLOR = 0x39ff14;
const PICKUP_RING = 0x00f0ff;
const SHIELD_COLOR = 0x00f0ff;
const MAGNET_COLOR = 0xc77dff;
const TRAFFIC_COLORS = [0x2a2a5a, 0x5a1a2a, 0x1a3a4a, 0x4a4a1a];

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

  createDrone(lane, zone) {
    const g = new THREE.Group();
    const color = DRONE_COLORS[Math.min(Math.max(zone, 1), 3) - 1];

    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.7, roughness: 0.35 })
    );
    body.castShadow = true;
    g.add(body);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.09, 10, 24),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2 })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color })
    );
    core.position.y = 0.25;
    g.add(core);

    const blink = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f })
    );
    blink.position.y = -0.6;
    g.add(blink);

    g.position.set(lane, 1.1, -330);
    this.scene.add(g);

    return {
      kind: 'drone',
      group: g,
      blink,
      vx: 0,
      passed: false,
      baseY: 1.1,
      phase: Math.random() * Math.PI * 2,
      bob: 0.35 + Math.random() * 0.3,
      radius: 1.5
    };
  }

  // ---- Verkehrsauto: fährt mit eigenem Tempo, bremst, wechselt Spuren (Kurven) ----
  createTraffic(lane) {
    const g = new THREE.Group();
    const bodyColor = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor, metalness: 0.6, roughness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.15
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0c1226, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.85
    });

    // Fahrgastzelle
    const body = makeBox(1.7, 0.62, 3.6, bodyMat);
    body.position.set(0, 0.68, 0);
    g.add(body);
    const cabin = makeBox(1.5, 0.45, 1.9, glassMat);
    cabin.position.set(0, 1.15, 0.1);
    g.add(cabin);

    // Unterboden-Glow
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x00222a, emissive: 0x00f0ff, emissiveIntensity: 1.8 });
    const glow = makeBox(1.6, 0.06, 3.2, glowMat);
    glow.position.y = 0.12;
    g.add(glow);

    // Scheinwerfer + Rücklicht
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd8fbff, emissiveIntensity: 2.6 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0x300008, emissive: 0xff2244, emissiveIntensity: 2.0 });
    for (const side of [-0.6, 0.6]) {
      const hl = makeBox(0.4, 0.12, 0.08, hlMat);
      hl.position.set(side, 0.72, -1.78);
      g.add(hl);
      const tl = makeBox(0.42, 0.12, 0.08, tlMat);
      tl.position.set(side, 0.72, 1.78);
      g.add(tl);
    }
    this.tlMat = tlMat;

    // Räder (schwarz, vereinfacht)
    const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14);
    tireGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x07070c, roughness: 0.92 });
    for (const [x, z] of [[-0.85, -1.2], [0.85, -1.2], [-0.85, 1.2], [0.85, 1.2]]) {
      const t = new THREE.Mesh(tireGeo, tireMat);
      t.position.set(x, 0.32, z);
      g.add(t);
    }

    g.position.set(lane, 0, -360);
    this.scene.add(g);

    // Geschwindigkeit relativ zum Spieler (0.4 = fährt langsam, wird eingeholt)
    const speedFactor = 0.32 + Math.random() * 0.28;
    return {
      kind: 'traffic',
      group: g,
      radius: 1.5,
      speedFactor,
      baseSpeedFactor: speedFactor,
      laneTarget: lane,
      laneX: lane,
      lateralSpeed: 2.4 + Math.random() * 1.6,
      laneTimer: 4 + Math.random() * 6,
      brakeTimer: 0,
      braking: false,
      passed: false,
      phase: Math.random() * Math.PI * 2
    };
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

    return { kind: 'pickup', group: g, ring, core, radius: 1.2 };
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

    return { kind, group: g, ring, core, radius: 1.2 };
  }

  reset() {
    for (const it of this.items.slice()) this.remove(it);
    this.items = [];
    this.t = 0;
    this.spawnTimer = 1.4;
  }

  update(delta, car, zone, difficulty, speed, magnetActive) {
    this.t += delta;
    this.currentZone = zone;
    const move = Math.max(speed, 4) * delta;
    let nearMisses = 0;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];

      if (it.kind === 'traffic') {
        // eigenes Vorwärts-Tempo (langsamer als der Spieler → wird eingeholt)
        it.group.position.z += move * it.speedFactor;

        // Spurwechsel (Kurven): regelmäßig Zielspur wechseln
        it.laneTimer -= delta;
        if (it.laneTimer <= 0 && it.brakeTimer <= 0) {
          const options = LANES.filter((l) => l !== it.laneTarget);
          it.laneTarget = options[Math.floor(Math.random() * options.length)];
          it.laneTimer = 5 + Math.random() * 6;
        }
        // seitlich zur Zielspur fahren
        const ddx = it.laneTarget - it.group.position.x;
        const lateral = Math.sign(ddx) * Math.min(Math.abs(ddx), it.lateralSpeed * delta);
        it.group.position.x += lateral;
        it.group.rotation.y = -lateral * 3.2;

        // Bremsen: periodisch kurz abbremsen (Rücklicht leuchtet)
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

        // Near Miss am Auto vorbei
        if (!it.passed && it.group.position.z > 0.9) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - car.x);
          if (dx < 3.6 && dx >= it.radius) nearMisses++;
        }
      } else if (it.kind === 'drone') {
        it.group.position.z += move;
        it.group.position.y = it.baseY + Math.sin(this.t * 2.2 + it.phase) * it.bob;
        if (it.vx !== 0) {
          it.group.position.x += it.vx * delta;
          if (it.group.position.x > 6.2) it.vx = -Math.abs(it.vx);
          if (it.group.position.x < -6.2) it.vx = Math.abs(it.vx);
        }
        it.group.rotation.y += delta * 1.5;
        it.blink.material.color.setHex(Math.sin(this.t * 6) > 0 ? 0xff3b2f : 0x220000);

        if (!it.passed && it.group.position.z > 0.6) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - car.x);
          if (dx < 3.4 && dx >= it.radius) nearMisses++;
        }
      } else {
        it.group.position.z += move;
        it.group.rotation.y += delta * 2.2;
        it.ring.rotation.z += delta * 1.6;

        if (magnetActive && it.group.position.z < 45) {
          const k = Math.min(1, delta * 5);
          it.group.position.x += (car.x - it.group.position.x) * k;
          it.group.position.z += (0.8 - it.group.position.z) * k * 0.8;
        }
      }

      if (it.group.position.z > 28) this.remove(it);
    }

    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0) {
      this.spawn(zone, difficulty);
      const gap = [0, 185, 150, 120][zone] * (difficulty === 3 ? 0.88 : difficulty === 2 ? 0.95 : 1);
      this.spawnTimer = gap / Math.max(speed, 8);
    }

    return { nearMisses };
  }

  spawn(zone, difficulty) {
    const r = Math.random();
    const trafficChance = [0, 0.22, 0.34, 0.42][zone];

    if (r < trafficChance) {
      this.addTraffic();
      return;
    }

    const r2 = (r - trafficChance) / (1 - trafficChance);
    if (zone === 1) {
      if (r2 < 0.42) this.addDrone();
      else if (r2 < 0.6) this.addPickup();
      else if (r2 < 0.7) this.addPowerup('shield');
      else if (r2 < 0.8) this.addPowerup('magnet');
      else this.addDronePair();
    } else if (zone === 2) {
      if (r2 < 0.34) this.addDrone();
      else if (r2 < 0.52) this.addDronePair();
      else if (r2 < 0.64) this.addPickup();
      else if (r2 < 0.73) this.addPowerup('shield');
      else if (r2 < 0.82) this.addPowerup('magnet');
      else this.addMovingDrone();
    } else {
      if (r2 < 0.28) this.addDronePair();
      else if (r2 < 0.46) this.addDrone();
      else if (r2 < 0.6) this.addMovingDrone();
      else if (r2 < 0.7) this.addDronePairWithPickup();
      else if (r2 < 0.8) this.addPickupRow();
      else if (r2 < 0.91) this.addPowerup('shield');
      else this.addPowerup('magnet');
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
    // selten zweites Auto auf Nachbarspur → es entsteht eine Lücke zum Überholen
    if (Math.random() < 0.4) {
      const other = LANES.filter((l) => l !== lane);
      this.items.push(this.createTraffic(other[Math.floor(Math.random() * other.length)]));
    }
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

  checkCollisions(car, opts) {
    const shield = !!(opts && opts.shield);
    let hit = null;
    let shieldBreak = false;
    let collected = 0;
    let gotShield = false;
    let gotMagnet = false;

    for (const it of this.items) {
      const dx = Math.abs(it.group.position.x - car.x);
      const dz = Math.abs(it.group.position.z);
      const dzLimit = it.kind === 'drone' ? 2.4 : 2.6;

      if (dx < it.radius && dz < dzLimit) {
        if (it.kind === 'drone' || it.kind === 'traffic') {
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

    return { hit, shieldBreak, collected, gotShield, gotMagnet };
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
