// Abstimmung der Fahrzeugkennwerte gegen Zielwerte (Entwicklungswerkzeug).
// Laeuft ohne Browser:  node tools/tune.mjs
// Gibt fuer jedes Fahrzeug die abgestimmten Parameter als JSON aus.

import { VehiclePhysics } from '../src/engine/physics.js';
import { VEHICLES, VEHICLE_ORDER } from '../src/engine/vehicleSpecs.js';
import { curvatureAhead } from '../src/engine/road.js';

const DT = 1 / 60;
const NO_INPUT = { left: false, right: false, forward: false, brake: false, boost: false, handbrake: false };

// Gerade (kappa=0, slope=0)
function straightRun(spec, setup, seconds) {
  const p = new VehiclePhysics(spec);
  p.s = 0; p.lat = 6.1;
  if (setup) setup(p);
  let t = 0, t100 = null, t200 = null, vmax = 0;
  for (let i = 0; i < seconds * 60; i++) {
    p.step(DT, { ...NO_INPUT, forward: true });
    p.s = 0; p.lat = 6.1; p.psi = 0;
    t += DT;
    const k = p.speedKmh;
    if (t100 === null && k >= 100) t100 = t;
    if (t200 === null && k >= 200) t200 = t;
    if (k > vmax) vmax = k;
  }
  return { t100, t200, vmax };
}

function brakeRun(spec) {
  const p = new VehiclePhysics(spec);
  p.s = 0; p.lat = 6.1;
  p.vwz = -27.78;
  let d = 0;
  for (let i = 0; i < 1200; i++) {
    const before = p.speed;
    p.step(DT, { ...NO_INPUT, brake: true });
    d += before * DT;
    p.s = 0; p.lat = 6.1; p.psi = 0;
    if (p.speed < 0.3) break;
  }
  return d;
}

function autopilot(p, lane) {
  const err = lane - p.lat;
  const k = curvatureAhead(p.s, 30);
  const wantPsi = Math.atan2(-err * 0.5, 22) + k * 22;
  const steer = (wantPsi - p.psi) * 2.2;
  return { left: steer > 0.015, right: steer < -0.015, forward: true, brake: false, boost: false, handbrake: false };
}

function trackRun(spec, seconds) {
  const p = new VehiclePhysics(spec);
  p.lat = 6.1;
  let maxLatG = 0, walls = 0, was = false, top = 0;
  for (let i = 0; i < seconds * 60; i++) {
    p.step(DT, autopilot(p, 6.1));
    maxLatG = Math.max(maxLatG, Math.abs(p.lateralG));
    top = Math.max(top, p.speedKmh);
    if (p.wall && !was) walls++;
    was = p.wall;
  }
  return { maxLatG, walls, top, dist: p.s };
}

function bisect(f, lo, hi, want, descending) {
  // f steigend (descending=false) oder fallend im Parameter
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const v = f(mid);
    if (descending ? v > want : v < want) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

const TARGETS = {
  phantom: { t100: 3.9, vmax: 265, latG: 1.42, brake: 36 },
  viper: { t100: 3.15, vmax: 282, latG: 1.62, brake: 31 },
  titan: { t100: 4.2, vmax: 300, latG: 1.22, brake: 44 }
};

for (const id of VEHICLE_ORDER) {
  const base = { ...VEHICLES[id] };
  const target = TARGETS[id];
  const sp = { ...base };

  // 1) maxDriveForce -> 0-100 (monoton steigend: mehr Kraft, kuerzere Zeit)
  sp.maxDriveForce = bisect((v) => {
    const s = { ...sp, maxDriveForce: v };
    const m = straightRun(s, null, 8);
    return m.t100 === null ? 99 : m.t100;
  }, base.maxDriveForce * 0.4, base.maxDriveForce * 2.4, target.t100, true);

  // 2) dragCdA -> Vmax (mehr Widerstand, niedrigere Vmax)
  sp.dragCdA = bisect((v) => {
    const s = { ...sp, dragCdA: v };
    const m = straightRun(s, null, 55);
    return m.vmax;
  }, 0.45, 1.6, target.vmax, false);

  // 3) Grip-Skalierung -> latG (mehr Grip, hoehere Querbeschleunigung)
  const gf = bisect((g) => {
    const s = { ...sp, gripFront: base.gripFront * g, gripRear: base.gripRear * g };
    const m = trackRun(s, 22);
    return m.maxLatG;
  }, 0.6, 1.6, target.latG, false);
  sp.gripFront = base.gripFront * gf;
  sp.gripRear = base.gripRear * gf;

  // 4) brakeForce -> Bremsweg (mehr Kraft, kuerzer)
  sp.brakeForce = bisect((v) => {
    const s = { ...sp, brakeForce: v };
    return brakeRun(s);
  }, base.brakeForce * 0.5, base.brakeForce * 2.0, target.brake, true);

  const m1 = straightRun(sp, null, 55);
  const m2 = brakeRun(sp);
  const m3 = trackRun(sp, 45);

  console.log(JSON.stringify({
    id,
    changed: {
      maxDriveForce: Math.round(sp.maxDriveForce),
      dragCdA: +sp.dragCdA.toFixed(3),
      gripFront: +sp.gripFront.toFixed(3),
      gripRear: +sp.gripRear.toFixed(3),
      brakeForce: Math.round(sp.brakeForce)
    },
    result: {
      t100: +(m1.t100 || 0).toFixed(2),
      t200: m1.t200 ? +m1.t200.toFixed(2) : null,
      vmax: Math.round(m1.vmax),
      brake: +m2.toFixed(1),
      latG: +m3.maxLatG.toFixed(2),
      walls: m3.walls,
      dist: Math.round(m3.dist)
    }
  }));
}
