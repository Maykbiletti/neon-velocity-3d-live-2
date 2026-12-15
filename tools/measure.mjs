// Messwerkzeug fuer Fahrphysik und Fahrzeugcharakteristik.
// Laeuft ohne Browser:  node tools/measure.mjs
//
// Misst je Fahrzeug:
//   - Beschleunigung 0-100 und 0-200 km/h (simulierte Gerade)
//   - Hoechstgeschwindigkeit (Gerade)
//   - Bremsweg aus 100 km/h
//   - Querbeschleunigung, Wandkontakte und Rundenzeit auf der echten Strecke
//     mit einem Spurhalter-Autopiloten
//   - Drift- und Gegenlenkverhalten
//   - "Zu schnell in die Kurve": Abflug bei Tempo X

import { VehiclePhysics } from '../src/engine/physics.js';
import { VEHICLES, VEHICLE_ORDER } from '../src/engine/vehicleSpecs.js';
import { sampleRoad, curvatureAhead, maxCurvatureAhead } from '../src/engine/road.js';

const DT = 1 / 60;
const NO_INPUT = { left: false, right: false, forward: false, brake: false, boost: false, handbrake: false };

// Gerade Teststrecke: nur s wird jeden Schritt auf 0 gesetzt (dort kappa=0, slope=0),
// damit nur Antrieb, Reifen und Luftwiderstand wirken. Gierwinkel, Querposition und
// Geschwindigkeit bleiben unangetastet.
function onStraight(spec, fn) {
  const p = new VehiclePhysics(spec);
  p.s = 0;
  p.lat = 6.1;
  return fn(p, () => {
    p.s = 0;
  });
}

export function measureStraight(spec, maxSeconds = 60) {
  return onStraight(spec, (p, reset) => {
    let t = 0;
    let t100 = null;
    let t200 = null;
    let vmax = 0;
    const steps = Math.round(maxSeconds / DT);
    for (let i = 0; i < steps; i++) {
      p.step(DT, { ...NO_INPUT, forward: true });
      reset();
      t += DT;
      const kmh = p.speedKmh;
      if (t100 === null && kmh >= 100) t100 = t;
      if (t200 === null && kmh >= 200) t200 = t;
      if (kmh > vmax) vmax = kmh;
    }
    return { t100, t200, vmax };
  });
}

export function measureBraking(spec) {
  return onStraight(spec, (p, reset) => {
    p.vwx = -Math.sin(0) * 27.78;
    p.vwz = -Math.cos(0) * 27.78;
    let dist = 0;
    for (let i = 0; i < 1200; i++) {
      const before = p.speed;
      p.step(DT, { ...NO_INPUT, brake: true });
      dist += before * DT;
      reset();
      if (p.speed < 0.3) break;
    }
    return { distance: dist };
  });
}

// Spurhalter: faehrt auf der mittleren Spur, lenkt vorausschauend in Kurven.
function autopilot(p, lane) {
  const err = lane - p.lat;
  const k = curvatureAhead(p.s, 30);
  const wantPsi = Math.atan2(-err * 0.5, 22) + k * 22;
  const steer = (wantPsi - p.psi) * 2.2;
  return { left: steer > 0.015, right: steer < -0.015, forward: true, brake: false, boost: false, handbrake: false };
}

export function measureTrack(spec, seconds = 60, lane = 6.1) {
  const p = new VehiclePhysics(spec);
  p.lat = lane;
  let maxLatG = 0;
  let wallHits = 0;
  let wasWall = false;
  let topSpeed = 0;
  let minSpeed = Infinity;
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    p.step(DT, autopilot(p, lane));
    maxLatG = Math.max(maxLatG, Math.abs(p.lateralG));
    topSpeed = Math.max(topSpeed, p.speedKmh);
    if (i > 600) minSpeed = Math.min(minSpeed, p.speedKmh);
    if (p.wall && !wasWall) wallHits++;
    wasWall = p.wall;
  }
  return {
    distance: p.s,
    maxLatG,
    wallHits,
    topSpeed,
    minSpeed,
    endSpeed: p.speedKmh,
    endedOffLane: Math.abs(p.lat - lane)
  };
}

// Zu schnell in die Kurve: Der Autopilot haelt eine Zielgeschwindigkeit und lenkt.
// Gemessen wird, bis zu welchem Tempo er die Spur ohne Wandkontakt halten kann.
export function cornerLimit(spec, startKmh, seconds = 26) {
  const p = new VehiclePhysics(spec);
  p.lat = 6.1;
  const v0 = startKmh / 3.6;
  p.vwz = -v0;
  let walls = 0;
  let was = false;
  let maxLat = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const ap = autopilot(p, 6.1);
    const target = v0;
    // Gas/Bremse auf Zieltempo regeln
    const err = target - p.speed;
    ap.forward = err > -0.5;
    ap.brake = err < -1.5;
    p.step(DT, ap);
    maxLat = Math.max(maxLat, Math.abs(p.lateralG));
    if (p.wall && !was) walls++;
    was = p.wall;
  }
  return { walls, maxLatG: maxLat, heldSpeed: p.speedKmh };
}

export function cornerOverspeed(spec, speedKmh) {
  let last = null;
  for (let kmh = 110; kmh <= 300; kmh += 10) {
    const r = cornerLimit(spec, kmh);
    last = { kmh, ...r };
    if (r.walls > 2) return last;
  }
  return last;
}

// Drifttest: bei 100 km/h auf der Geraden einlenken + Handbremse, dann dosiert
// gegenlenken und das Gas stehen lassen. Geprueft wird, ob sich das Fahrzeug faengt.
export function driftTest(spec) {
  return onStraight(spec, (p, reset) => {
    p.vwx = 0;
    p.vwz = -27.78;
    let maxYaw = 0;
    let maxSlip = 0;
    let spunOut = false;
    // 0.5 s: rechts einlenken + Handbremse (Drift einleiten)
    for (let i = 0; i < 30; i++) {
      p.step(DT, { left: false, right: true, forward: false, brake: false, boost: false, handbrake: true });
      reset();
      maxYaw = Math.max(maxYaw, Math.abs(p.r));
      maxSlip = Math.max(maxSlip, Math.abs(p.slipAngleRear));
      if (Math.abs(p.slipAngleRear) > 1.3) spunOut = true;
    }
    const driftAngle = p.slipAngleRear;
    // Gegenlenken, sobald die Gierrate ihr Vorzeichen wechselt (= Auto faengt sich)
    for (let i = 0; i < 150; i++) {
      const slipping = Math.abs(p.slipAngleRear) > 0.12;
      const counter = p.r < -0.02; // driftet noch nach rechts -> links gegenlenken
      p.step(DT, { left: counter && slipping, right: false, forward: true, brake: false, boost: false, handbrake: false });
      reset();
      maxYaw = Math.max(maxYaw, Math.abs(p.r));
      maxSlip = Math.max(maxSlip, Math.abs(p.slipAngleRear));
      if (Math.abs(p.slipAngleRear) > 1.3) spunOut = true;
      if (!slipping && i > 30) break;
    }
    return {
      driftAngleDeg: (driftAngle * 180) / Math.PI,
      maxSlipDeg: (maxSlip * 180) / Math.PI,
      maxYawRate: maxYaw,
      recovered: !spunOut && Math.abs(p.slipAngleRear) < 0.15,
      endSlipDeg: (Math.abs(p.slipAngleRear) * 180) / Math.PI
    };
  });
}

// --------------------------------------------------------------------------
function fmt(v, digits = 1) {
  return typeof v === 'number' && isFinite(v) ? v.toFixed(digits) : '--';
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/measure.mjs')) {
  const rows = [];
  for (const id of VEHICLE_ORDER) {
    const spec = VEHICLES[id];
    const straight = measureStraight(spec, 75);
    const braking = measureBraking(spec);
    const track = measureTrack(spec, 60);
    const drift = driftTest(spec);
    rows.push({ id, spec, straight, braking, track, drift });
  }
  console.log('');
  console.log('FAHRZEUGMESSUNGEN (Simulation, 1/60 s Schritte)');
  console.log('='.repeat(96));
  console.log('Modell    | 0-100   | 0-200   | Vmax    | Brems 100 | Quer-G max | Wandkontakte | Drift Grad | faengt sich');
  console.log('-'.repeat(96));
  for (const r of rows) {
    console.log(
      r.spec.name.padEnd(9) + ' | ' +
      (fmt(r.straight.t100, 2) + ' s').padEnd(7) + ' | ' +
      (fmt(r.straight.t200, 2) + ' s').padEnd(7) + ' | ' +
      (fmt(r.straight.vmax, 0) + ' km/h').padEnd(7) + ' | ' +
      (fmt(r.braking.distance, 1) + ' m').padEnd(9) + ' | ' +
      (fmt(r.track.maxLatG, 2) + ' g').padEnd(10) + ' | ' +
      String(r.track.wallHits).padEnd(12) + ' | ' +
      (fmt(r.drift.driftAngleDeg, 1) + '°').padEnd(10) + ' | ' +
      (r.drift.recovered ? 'ja' : 'NEIN')
    );
  }
  console.log('');
  console.log('STRECKENTEST 60 s Autopilot');
  console.log('-'.repeat(96));
  for (const r of rows) {
    console.log(
      r.spec.name.padEnd(9) + ' Strecke ' + fmt(r.track.distance, 0) + ' m, ' +
      'Tempo ' + fmt(r.track.minSpeed, 0) + '-' + fmt(r.track.topSpeed, 0) + ' km/h, ' +
      'Endtempo ' + fmt(r.track.endSpeed, 0) + ' km/h, ' +
      'Spurabweichung ' + fmt(r.track.endedOffLane, 2) + ' m'
    );
  }
  console.log('');
  console.log('KURVENGRENZE (Autopilot auf der mittleren Spur, 26 s)');
  console.log('-'.repeat(96));
  for (const r of rows) {
    const out = [];
    for (const kmh of [150, 180, 210, 240, 270]) {
      const res = cornerLimit(r.spec, kmh);
      out.push(kmh + ':' + (res.walls <= 2 ? 'ok' : 'Wand(' + res.walls + ')'));
    }
    console.log(r.spec.name.padEnd(9) + out.join('  '));
  }
  console.log('');
}
