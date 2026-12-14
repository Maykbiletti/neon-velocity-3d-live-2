import * as THREE from 'three';

const LANES = [-4.5, 0, 4.5];
const DRONE_COLORS = [0xff2ec4, 0xff3b2f, 0xffb300];
const PICKUP_COLOR = 0x39ff14;
const PICKUP_RING = 0x00f0ff;
const SHIELD_COLOR = 0x00f0ff;
const MAGNET_COLOR = 0xc77dff;

export class Obstacles {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.t = 0;
    this.spawnTimer = 1.4;
    this.currentZone = 1;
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
      it.group.position.z += move;

      if (it.kind === 'drone') {
        it.group.position.y = it.baseY + Math.sin(this.t * 2.2 + it.phase) * it.bob;
        if (it.vx !== 0) {
          it.group.position.x += it.vx * delta;
          if (it.group.position.x > 6.2) it.vx = -Math.abs(it.vx);
          if (it.group.position.x < -6.2) it.vx = Math.abs(it.vx);
        }
        it.group.rotation.y += delta * 1.5;
        it.blink.material.color.setHex(Math.sin(this.t * 6) > 0 ? 0xff3b2f : 0x220000);

        // Near Miss: Drohne passiert das Auto knapp, ohne Kollision
        if (!it.passed && it.group.position.z > 0.6) {
          it.passed = true;
          const dx = Math.abs(it.group.position.x - car.x);
          if (dx < 3.4 && dx >= it.radius) nearMisses++;
        }
      } else {
        it.group.rotation.y += delta * 2.2;
        it.ring.rotation.z += delta * 1.6;

        // Magnet zieht Pickups und Powerups an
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
    if (zone === 1) {
      if (r < 0.45) this.addDrone();
      else if (r < 0.62) this.addPickup();
      else if (r < 0.72) this.addPowerup('shield');
      else if (r < 0.82) this.addPowerup('magnet');
      else this.addDronePair();
    } else if (zone === 2) {
      if (r < 0.35) this.addDrone();
      else if (r < 0.55) this.addDronePair();
      else if (r < 0.66) this.addPickup();
      else if (r < 0.75) this.addPowerup('shield');
      else if (r < 0.84) this.addPowerup('magnet');
      else this.addMovingDrone();
    } else {
      if (r < 0.3) this.addDronePair();
      else if (r < 0.48) this.addDrone();
      else if (r < 0.62) this.addMovingDrone();
      else if (r < 0.72) this.addDronePairWithPickup();
      else if (r < 0.82) this.addPickupRow();
      else if (r < 0.91) this.addPowerup('shield');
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
        if (it.kind === 'drone') {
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
