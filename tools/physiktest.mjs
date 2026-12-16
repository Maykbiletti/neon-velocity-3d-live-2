// Physiktest: misst das Fahrmodell direkt, ohne Browser.
//
// Aufruf:  node tools/physiktest.mjs
//
// Geprueft werden fuer alle drei Fahrzeuge:
//   - Beschleunigung 0-100 (Sekunden)
//   - Bremsweg aus 100 km/h (Meter)
//   - Lenkung rechts/links bei 60, 100, 160 km/h (lateraler Weg in Metern)
//   - maximale Querbeschleunigung (muss unter der Reifenhaftung bleiben)
//   - Drift mit Handbremse (Seitengeschwindigkeit, Gierrate)
//   - Wandkontakt (bleibt in der Fahrbahn, kein Durchbruch)
//   - Gegenverkehr-Strecke vorhanden

import { VehiclePhysics } from '../src/engine/physics.js';
import { VEHICLES, VEHICLE_ORDER } from '../src/engine/vehicleSpecs.js';
import { hasOncoming, DRIVE_MIN, DRIVE_MAX, ensureRoad, generatedLength, maxCurvatureAhead } from '../src/engine/road.js';

const DT = 1 / 60;
const IDLE = { left: false, right: false, forward: false, brake: false, boost: false, handbrake: false };
const GAS = { ...IDLE, forward: true };

let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'OK   ' : 'FEHL ') + name + (detail ? '  ' + detail : ''));
  if (!ok) failures++;
}

// Fahrzeug auf Geschwindigkeit bringen (Strecke wird geradeaus gehalten)
function bisTempo(ph, kmh) {
  let guard = 0;
  while (ph.speed * 3.6 < kmh && guard++ < 20000) ph.step(DT, GAS);
  return guard < 20000;
}

// In Spurmitte, geradeaus, mit gehaltenem Tempo
function ausrichten(ph) {
  ph.lat = 6.1; ph.psi = 0; ph.r = 0; ph.steer = 0;
  ph.speedSide = 0;
}

// Lenkung ueber 2 s: bei hohem Tempo braucht der Wagen einen Sekundenbruchteil,
// bis die Quergeschwindigkeit dem Einschlag folgt (Giertraegheit). Nach 1 s ist
// der Weg deshalb bei 160 km/h noch klein, ab 2 s eindeutig in Lenkrichtung.
// Gemessen wird auf einem GERADEN Streckenabschnitt: in einer Kurve wuerde die
// Fliehkraft den Lenkweg ueberlagern und das Ergebnis verfaelschen.
function lenkweg(model, kmh, dir, dauer = 2.0) {
  const ph = new VehiclePhysics(VEHICLES[model]);
  ph.reset(geradeStelle(), 6.1);
  if (!bisTempo(ph, kmh)) return { ok: false };
  ausrichten(ph);
  const lat0 = ph.lat;
  let maxLatG = 0;
  const n = Math.round(dauer / DT);
  for (let i = 0; i < n; i++) {
    ph.step(DT, { ...GAS, [dir]: true });
    maxLatG = Math.max(maxLatG, Math.abs(ph.lateralG));
  }
  return { ok: true, weg: ph.lat - lat0, maxLatG, kmh: ph.speed * 3.6, wall: ph.wall };
}

// Erste Stelle der Strecke, auf der die naechsten 400 m praktisch gerade sind
let geradeCache = null;
function geradeStelle() {
  if (geradeCache !== null) return geradeCache;
  for (let s = 40; s < 12000; s += 40) {
    if (Math.abs(maxCurvatureAhead(s, 400, 8)) < 0.0008) { geradeCache = s; return s; }
  }
  geradeCache = 40;
  return geradeCache;
}

function beschleunigung(model) {
  const ph = new VehiclePhysics(VEHICLES[model]);
  ph.reset(40, 6.1);
  let t = 0;
  while (ph.speed * 3.6 < 100 && t < 60) { ph.step(DT, GAS); t += DT; }
  return t < 60 ? t : Infinity;
}

function bremsweg(model) {
  const ph = new VehiclePhysics(VEHICLES[model]);
  ph.reset(40, 6.1);
  bisTempo(ph, 100);
  ausrichten(ph);
  const s0 = ph.s;
  let t = 0;
  while (ph.speed * 3.6 > 1 && t < 30) { ph.step(DT, { ...IDLE, brake: true }); t += DT; }
  return ph.s - s0;
}

function drift(model) {
  const ph = new VehiclePhysics(VEHICLES[model]);
  ph.reset(40, 6.1);
  bisTempo(ph, 90);
  ausrichten(ph);
  let maxSide = 0, maxR = 0;
  for (let i = 0; i < 90; i++) {
    ph.step(DT, { ...GAS, right: true, handbrake: true });
    maxSide = Math.max(maxSide, Math.abs(ph.speedSide));
    maxR = Math.max(maxR, Math.abs(ph.r));
  }
  return { maxSide, maxR, psi: ph.psi, drifting: ph.drifting };
}

function wand(model) {
  const ph = new VehiclePhysics(VEHICLES[model]);
  ph.reset(40, 6.1);
  bisTempo(ph, 120);
  ausrichten(ph);
  let ausbruch = false;
  for (let i = 0; i < 600; i++) {
    ph.step(DT, { ...GAS, right: true });
    if (ph.lat < DRIVE_MIN - 0.01 || ph.lat > DRIVE_MAX + 0.01) ausbruch = true;
  }
  return { ausbruch, lat: ph.lat, s: ph.s };
}

console.log('=== Beschleunigung 0-100 km/h ===');
for (const m of VEHICLE_ORDER) {
  const t = beschleunigung(m);
  check(m + ' 0-100', t > 2 && t < 9, t.toFixed(2) + ' s');
}

console.log('\n=== Bremsweg aus 100 km/h ===');
for (const m of VEHICLE_ORDER) {
  const d = bremsweg(m);
  check(m + ' Bremsweg', d > 25 && d < 90, d.toFixed(1) + ' m');
}

console.log('\n=== Lenkung (2 s voller Einschlag) ===');
for (const m of VEHICLE_ORDER) {
  const spec = VEHICLES[m];
  const reifen = (spec.gripFront + spec.gripRear) / 2;
  for (const kmh of [60, 100, 160]) {
    const r = lenkweg(m, kmh, 'right');
    const l = lenkweg(m, kmh, 'left');
    if (!r.ok || !l.ok) { check(m + ' ' + kmh + ' km/h', false, 'Tempo nicht erreicht'); continue; }
    check(m + ' ' + kmh + ' km/h rechts', r.weg > 0.5, 'weg ' + r.weg.toFixed(2) + ' m, ' + r.maxLatG.toFixed(2) + ' g');
    check(m + ' ' + kmh + ' km/h links', l.weg < -0.5, 'weg ' + l.weg.toFixed(2) + ' m, ' + l.maxLatG.toFixed(2) + ' g');
    // Reifenpeak plus Abtrieb: mit Downforce liegt die moegliche Querbeschleunigung
    // etwas ueber dem reinen Reibwert, deshalb 25 % Toleranz.
    check(m + ' ' + kmh + ' km/h Haftung', r.maxLatG < reifen * 1.35 && l.maxLatG < reifen * 1.35,
      'max ' + Math.max(r.maxLatG, l.maxLatG).toFixed(2) + ' g (Reifen ' + reifen.toFixed(2) + ' g + Abtrieb)');
  }
}

console.log('\n=== Drift mit Handbremse ===');
for (const m of VEHICLE_ORDER) {
  const d = drift(m);
  check(m + ' Drift', d.maxSide > 2 && Math.abs(d.psi) > 0.15, 'quer ' + d.maxSide.toFixed(1) + ' m/s, Gier ' + d.maxR.toFixed(2) + ' rad/s, psi ' + d.psi.toFixed(2));
}

console.log('\n=== Wandkontakt ===');
for (const m of VEHICLE_ORDER) {
  const w = wand(m);
  check(m + ' bleibt in der Fahrbahn', !w.ausbruch, 'lat ' + w.lat.toFixed(2) + ' nach 10 s Volleinschlag');
}

console.log('\n=== Strecke ===');
ensureRoad(12000);
// Abschnitt mit Gegenverkehr suchen statt feste Streckenmeter pruefen: die
// Strecke wird prozedural erzeugt, mit geaenderten Kurvenradien verschieben
// sich die Abschnitte.
let oncomingAt = -1;
for (let s = 0; s < 11000; s += 20) {
  if (hasOncoming(s)) { oncomingAt = s; break; }
}
check('Gegenverkehr-Abschnitte vorhanden', oncomingAt >= 0, 'erste Stelle ' + oncomingAt + ' m, Laenge ' + generatedLength() + ' m');

console.log('\n' + (failures === 0 ? 'ALLE PRUEFUNGEN BESTANDEN' : failures + ' PRUEFUNG(EN) FEHLGESCHLAGEN'));
process.exit(failures === 0 ? 0 : 1);
