// Strassenverkehr auf Streckenkoordinaten.
//
// Jedes Fahrzeug hat eigene Geschwindigkeit, Beschleunigung und Bremsverzoegerung.
// Es faehrt in Metern (s) und lateralem Versatz, folgt der Strecke, bremst
// vorausschauend vor Kurven und vor langsameren Fahrzeugen, blinkt beim
// Spurwechsel und wechselt nur, wenn die Zielspur frei ist.

import {
  sampleRoad, roadToWorld, LANES, ONCOMING_LANES, hasOncoming
} from './road.js';
import { createTrafficCar } from './trafficCar.js';

// Fahrzeugtypen mit eigenen Fahrprofilen
export const TRAFFIC_TYPES = [
  {
    id: 'compact', name: 'Kleinwagen', weight: 0.30,
    mass: 1150, power: 62000, maxSpeed: 168 / 3.6, accel: 2.1, brakeMax: 6.8,
    length: 4.0, width: 1.78, reactionTime: 0.9
  },
  {
    id: 'sedan', name: 'Limousine', weight: 0.28,
    mass: 1520, power: 105000, maxSpeed: 192 / 3.6, accel: 1.8, brakeMax: 6.2,
    length: 4.7, width: 1.86, reactionTime: 1.0
  },
  {
    id: 'suv', name: 'SUV', weight: 0.20,
    mass: 1940, power: 132000, maxSpeed: 178 / 3.6, accel: 1.6, brakeMax: 5.8,
    length: 4.9, width: 2.0, reactionTime: 1.1
  },
  {
    id: 'van', name: 'Transporter', weight: 0.14,
    mass: 2340, power: 112000, maxSpeed: 155 / 3.6, accel: 1.35, brakeMax: 5.2,
    length: 5.6, width: 2.05, reactionTime: 1.2
  },
  {
    id: 'sport', name: 'Sportwagen', weight: 0.08,
    mass: 1280, power: 195000, maxSpeed: 238 / 3.6, accel: 2.9, brakeMax: 7.6,
    length: 4.3, width: 1.9, reactionTime: 0.7
  }
];

const PAINTS = [
  0x8a9099, 0x1e2a44, 0x7a1a22, 0x2c4a2e, 0xd8d8d8, 0x2a2a2e,
  0x35507a, 0xb07a1e, 0x556070, 0x6a1f5a, 0x1a1a20, 0x9aa4b0
];

function pickType(rnd) {
  let acc = 0;
  for (const t of TRAFFIC_TYPES) {
    acc += t.weight;
    if (rnd <= acc) return t;
  }
  return TRAFFIC_TYPES[0];
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Traffic {
  constructor(scene) {
    this.scene = scene;
    this.cars = [];
    this.targetCount = 14;
    this.time = 0;
    this.rng = mulberry(0x2c1b3e4f);
    this.spawnTimer = 0;
  }

  reset(carS) {
    for (const c of this.cars.slice()) this.remove(c);
    this.cars = [];
    this.time = 0;
    this.spawnTimer = 0.4;
    this.rng = mulberry(0x2c1b3e4f);
    for (let i = 0; i < this.targetCount; i++) {
      this.spawn(carS + 70 + i * 52 + this.rng() * 25, true);
    }
  }

  spawn(atS, initial) {
    const rng = this.rng;
    const type = pickType(rng());
    const oncoming = hasOncoming(atS) && rng() < 0.4;
    const lanes = oncoming ? ONCOMING_LANES : LANES;
    const laneIdx = Math.floor(rng() * lanes.length);
    const paint = PAINTS[Math.floor(rng() * PAINTS.length)];
    const mesh = createTrafficCar(type, paint, this.scene);
    const car = {
      type,
      mesh,
      s: atS,
      lat: lanes[laneIdx],
      lanes,
      laneIdx,
      targetLaneIdx: laneIdx,
      oncoming,
      // Stadtverkehr, kein Autobahntempo: rund ein Drittel bis knapp die Haelfte
      // der Hoechstgeschwindigkeit (50-80 km/h), damit Ueberholen und Ausweichen
      // im Spiel bleibt.
      speed: type.maxSpeed * (oncoming ? 0.32 + rng() * 0.08 : 0.32 + rng() * 0.14),
      cruise: type.maxSpeed * (oncoming ? 0.32 + rng() * 0.08 : 0.32 + rng() * 0.14),
      accel: type.accel * (0.85 + rng() * 0.32),
      brakeDecel: type.brakeMax * (0.85 + rng() * 0.3),
      aggression: rng(),
      braking: false,
      currentBrake: 0,
      indicator: 0,
      indicatorPhase: rng() * 6.28,
      laneChangeTimer: 2 + rng() * 10,
      laneChangeCooldown: 0,
      yaw: 0
    };
    mesh.speedRef = car.speed;
    this.cars.push(car);
    return car;
  }

  remove(car) {
    car.mesh.dispose();
    const i = this.cars.indexOf(car);
    if (i !== -1) this.cars.splice(i, 1);
  }

  // Abstand zum naechsten Fahrzeug in gleicher Richtung auf gleicher Spur
  nearestAhead(car) {
    let best = Infinity;
    let bestCar = null;
    const margin = car.type.width + 1.25;
    for (const o of this.cars) {
      if (o === car || o.oncoming !== car.oncoming) continue;
      const ds = o.s - car.s;
      if (ds <= 0.5 || ds > 230) continue;
      if (Math.abs(o.lat - car.lat) > margin) continue;
      if (ds < best) { best = ds; bestCar = o; }
    }
    return { gap: best, car: bestCar };
  }

  // Spurwechsel: Zielspur muss auf [-18, +42] m frei sein
  laneFree(car, laneIdx) {
    const targetLat = car.lanes[laneIdx];
    for (const o of this.cars) {
      if (o === car || o.oncoming !== car.oncoming) continue;
      if (Math.abs(o.lat - targetLat) > 2.5) continue;
      const ds = o.s - car.s;
      if (ds > -16 && ds < 40) return false;
    }
    return true;
  }

  // Hoechstgeschwindigkeit aus der Kurve (Querbeschleunigung begrenzt)
  curveLimit(s, type) {
    let worst = 0;
    for (let d = 0; d <= 110; d += 10) {
      const k = Math.abs(sampleRoad(s + d, sampleScratch).kappa);
      if (k > worst) worst = k;
    }
    if (worst < 1e-4) return type.maxSpeed;
    const aLat = 3.6 + type.brakeMax * 0.3;
    return Math.min(type.maxSpeed, Math.sqrt(aLat / worst));
  }

  update(delta, playerS, playerLat, playerSpeed, grip) {
    this.time += delta;
    const gripFactor = grip === undefined ? 1 : grip;

    for (const car of this.cars) {
      // 1) Vorausschauende Geschwindigkeitswahl
      const curveV = this.curveLimit(car.s, car.type);
      let desired = Math.min(car.cruise, curveV);

      // 2) Abstand zum Vordermann
      const ahead = this.nearestAhead(car);
      let followBrake = 0;
      if (ahead.gap < 95) {
        const leadSpeed = ahead.car ? ahead.car.speed : 0;
        const safeGap = 5 + car.speed * 1.1;
        const gapError = ahead.gap - safeGap;
        if (gapError < 28) {
          const closing = Math.max(0, car.speed - leadSpeed);
          const neededDecel = (closing * closing) / (2 * Math.max(ahead.gap, 2));
          followBrake = Math.min(car.brakeDecel * 1.4, neededDecel + Math.max(0, -gapError) * 0.4);
          desired = Math.min(desired, leadSpeed + gapError * 0.28);
        }
      }
      desired = Math.max(0, desired);

      // 3) Eigene Laengsdynamik (Beschleunigen / Verzoegern)
      if (car.speed < desired - 0.25) {
        const acc = car.accel * gripFactor * (1 - Math.pow(car.speed / car.type.maxSpeed, 1.7));
        car.speed = Math.min(desired, car.speed + Math.max(0.15, acc) * delta);
      } else if (car.speed > desired + 0.15) {
        const decel = Math.max(car.brakeDecel * gripFactor, (car.speed - desired) * 1.5);
        car.speed = Math.max(desired, car.speed - decel * delta);
      }
      if (followBrake > 0.5) {
        car.speed = Math.max(0, car.speed - followBrake * delta);
      }
      car.currentBrake = followBrake;
      car.braking = followBrake > 0.7 || car.speed < desired - 1.6;

      // 4) Spurwechsel / Ueberholen
      car.laneChangeCooldown = Math.max(0, car.laneChangeCooldown - delta);
      car.laneChangeTimer -= delta;
      const blocked = ahead.gap < 65 && ahead.car && ahead.car.speed < car.speed - 2.0;
      if (car.laneChangeCooldown <= 0 && (blocked || car.laneChangeTimer <= 0)) {
        const options = [];
        for (let i = 0; i < car.lanes.length; i++) {
          if (i === car.laneIdx) continue;
          if (!this.laneFree(car, i)) continue;
          const dist = Math.abs(i - car.laneIdx);
          options.push({ i, score: 3 - dist + this.rng() * 0.6 });
        }
        if (options.length > 0 && (blocked || this.rng() < 0.55)) {
          options.sort((a, b) => b.score - a.score);
          car.targetLaneIdx = options[0].i;
          car.indicator = car.lanes[car.targetLaneIdx] > car.lat ? 1 : -1;
          car.laneChangeCooldown = 6 + this.rng() * 9;
          car.laneChangeTimer = 4 + this.rng() * 8;
        } else {
          car.laneChangeTimer = 2 + this.rng() * 4;
        }
      }

      const targetLat = car.lanes[car.targetLaneIdx];
      const latDiff = targetLat - car.lat;
      if (Math.abs(latDiff) > 0.05) {
        const lateralRate = 0.9 + car.type.width * 0.3 + car.aggression * 0.6;
        car.lat += Math.sign(latDiff) * Math.min(Math.abs(latDiff), lateralRate * delta);
        car.yaw = -Math.sign(latDiff) * Math.min(0.1, Math.abs(latDiff) * 0.06);
        car.indicator = Math.sign(latDiff);
      } else {
        car.lat = targetLat;
        car.laneIdx = car.targetLaneIdx;
        car.yaw *= 0.86;
        car.indicator = 0;
      }

      // 5) Spieler voraus: nicht auffahren
      if (!car.oncoming) {
        const ds = playerS - car.s;
        if (ds > 0.5 && ds < 65 && Math.abs(playerLat - car.lat) < 3.3) {
          const closing = Math.max(0, car.speed - playerSpeed);
          if (closing > 0.4 || ds < 14) {
            car.speed = Math.max(0, car.speed - Math.max(3.2, closing) * delta);
            car.currentBrake = Math.max(car.currentBrake, 3.2);
            car.braking = true;
          }
        }
      }

      // 6) Bewegung auf der Strecke
      car.s += (car.oncoming ? -1 : 1) * car.speed * delta;
      car.mesh.speedRef = car.speed;

      // 7) Platzierung und Optik
      const p = roadToWorld(car.s, car.lat, 0, worldScratch);
      car.mesh.group.position.set(p.x, p.y, p.z);
      const heading = p.h + (car.oncoming ? 0 : Math.PI) + car.yaw;
      car.mesh.group.rotation.set(0, heading, 0);
      car.mesh.group.rotation.x = Math.max(-0.05, Math.min(0.05, p.slope));
      car.mesh.group.rotation.z = -p.banking * 0.6;
      car.mesh.update(delta, car.braking ? 1 : 0, car.indicator, this.time + car.indicatorPhase);
    }

    // ---------- Aufraeumen ----------
    for (const car of this.cars.slice()) {
      if (car.oncoming) {
        if (car.s < playerS - 160 || car.s > playerS + 900) this.remove(car);
      } else if (car.s < playerS - 100 || car.s > playerS + 820) {
        this.remove(car);
      }
    }

    // ---------- Nachbesetzen ----------
    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0 && this.cars.length < this.targetCount) {
      this.spawn(playerS + 620 + this.rng() * 90, false);
      this.spawnTimer = 0.5 + this.rng() * 0.8;
    }
  }

  // Kollision mit dem Spieler: liefert das getroffene Fahrzeug oder null
  checkCollision(playerS, playerLat, playerLength, playerWidth) {
    for (const car of this.cars) {
      const ds = Math.abs(car.s - playerS);
      const dLat = Math.abs(car.lat - playerLat);
      const lenSum = (car.type.length + playerLength) * 0.44;
      const widSum = (car.type.width + playerWidth) * 0.44;
      if (ds < lenSum && dLat < widSum) return car;
    }
    return null;
  }
}

const sampleScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
const worldScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
