// Unendliche, deterministisch generierte Strecke.
//
// Die Mittellinie ist eine Funktion der Streckenkoordinate s (Meter). Sie wird
// stueckweise aus Geraden, Kurven, Schikanen und langen Sweepern zusammengesetzt
// und in einer Tabelle alle TABLE_STEP Meter integriert. Die Tabelle waechst
// bei Bedarf nach vorn; ein Rundkurs-Schliesszwang besteht nicht.
//
// Vorzeichen: h (Heading) positiv = Linkskurve, kappa positiv = Linkskurve.
// Lateraler Versatz: 0 = Mittellinie, positiv = nach rechts (Fahrtrichtung).
//
// Radien: Die Fahrzeuge fahren 230 bis 300 km/h. Bei 250 km/h (69 m/s) braucht
// eine Kurve mit 420 m Radius rund 11,4 m/s² Querbeschleunigung – das ist mit
// Abtrieb fahrbar. Die frueheren Radien von 125 bis 170 m verlangten dagegen
// 3 bis 4 g und waren damit physikalisch nicht fahrbar: der Wagen lief in
// jeder Kurve nach aussen an die Wand.

export const ROAD_HALF = 13.2;        // halbe Gesamtbreite inkl. Gegenverkehr
export const DRIVE_MIN = 0.95;        // innen (Mittelleitplanke)
export const DRIVE_MAX = 12.55;       // aussen (Leitplanke)
export const LANES = [2.5, 6.1, 9.7]; // drei Fahrspuren in Fahrtrichtung
export const ONCOMING_LANES = [-2.5, -6.1, -9.7];
export const SIDEWALK_INNER = 13.5;
export const SIDEWALK_OUTER = 17.2;
export const TABLE_STEP = 2;

// ---------- Deterministischer Zufall (mulberry32) ----------
function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Tabellen (wachsen bei Bedarf) ----------
const X = [], Z = [], H = [], Y = [], K = [], SL = [];
const FEAT = []; // Feature-Codes je Tabellenpunkt: siehe FLAG_*
const FLAG_TUNNEL = 1, FLAG_BRIDGE = 2, FLAG_ONCOMING = 4, FLAG_RAMP = 8;
const DISTRICTS = []; // District-Code je Tabellenpunkt (0..3)

const scratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
let generated = 0;         // bisher erzeugte Meter
let cursor = { h: 0, x: 0, z: 0, y: 0, slope: 0, kappa: 0 };
let rng = makeRng(0x51a7c0de);
let generatorState = { straightIdx: 0, pendingKappa: 0, slopeTarget: 0, slopeCursor: 0, lastDistrict: -1, districtLeft: 0, district: 0 };
const BLOCK_LEN = 780;

function pushRow(kappa, slope, flags, district) {
  K.push(kappa);
  SL.push(slope);
  FEAT.push(flags);
  DISTRICTS.push(district);
}

// Ein Segment mit Kruemmung `targetKappa` fuer `len` Meter anhaengen.
// Die Kruemmung wird am Anfang und am Ende ueber je RAMP_LEN Meter weich
// ein- und ausgefahren (Klothoiden-artig), damit kein Knick entsteht.
const RAMP_LEN = 64;

function appendSegment(len, targetKappa) {
  const steps = Math.max(1, Math.round(len / TABLE_STEP));
  const rampSteps = Math.max(1, Math.min(Math.round(RAMP_LEN / TABLE_STEP), Math.floor(steps * 0.35)));
  const startKappa = cursor.kappa; // 0, wenn ein Gerade vorausging

  for (let i = 0; i < steps; i++) {
    let kappa;
    if (i < rampSteps) {
      // Rampe hinein: startKappa -> targetKappa
      const t = (i + 0.5) / rampSteps;
      kappa = startKappa + (targetKappa - startKappa) * t;
    } else if (i >= steps - rampSteps) {
      // Rampe hinaus: targetKappa -> 0
      const t = (steps - i - 0.5) / rampSteps;
      kappa = targetKappa * t;
    } else {
      kappa = targetKappa;
    }
    cursor.kappa = kappa;

    // Steigung: sanft zum Zielwert
    const slopeRate = 0.00016 * TABLE_STEP;
    const diff = generatorState.slopeTarget - cursor.slope;
    cursor.slope += Math.max(-slopeRate, Math.min(slopeRate, diff));
    cursor.slope = Math.max(-0.06, Math.min(0.06, cursor.slope));

    // District in Bloecken neu wuerfeln
    if (generatorState.districtLeft <= 0) {
      let d = Math.floor(rng() * 4);
      if (d === generatorState.lastDistrict) d = (d + 1 + Math.floor(rng() * 2)) % 4;
      generatorState.district = d;
      generatorState.lastDistrict = d;
      generatorState.districtLeft = Math.round((BLOCK_LEN * (0.7 + rng() * 0.8)) / TABLE_STEP);
    }
    generatorState.districtLeft--;

    pushRow(kappa, cursor.slope, 0, generatorState.district);

    // integrieren (Mittelpunktsregel)
    const hMid = cursor.h + kappa * TABLE_STEP * 0.5;
    X.push(cursor.x);
    Z.push(cursor.z);
    H.push(cursor.h);
    Y.push(cursor.y);
    cursor.x += -Math.sin(hMid) * TABLE_STEP;
    cursor.z += -Math.cos(hMid) * TABLE_STEP;
    cursor.y += cursor.slope * TABLE_STEP;
    cursor.h += kappa * TABLE_STEP;
  }
  cursor.kappa = 0;
  generated += steps * TABLE_STEP;
}

function setSlopeTarget(v) { generatorState.slopeTarget = v; }

// Marker fuer Sonderabschnitte in bereits erzeugte Zellen schreiben
function markFeature(fromS, len, flag) {
  const a = Math.max(0, Math.floor(fromS / TABLE_STEP));
  const b = Math.min(FEAT.length - 1, Math.floor((fromS + len) / TABLE_STEP));
  for (let i = a; i <= b; i++) FEAT[i] = (FEAT[i] || 0) | flag;
}

// ---------- Generator: ein Abschnitt (Gerade + Kurve) ----------
function generateNextSection() {
  const st = generatorState;
  const i = st.straightIdx++;
  const r = rng();

  // Laenge der Geraden (Luft zwischen den Kurven)
  let straightLen = 170 + rng() * 240;
  if (i === 0) straightLen = 460;

  // Besonderheit auf dieser Geraden?
  let feature = 0;
  let featureLen = 0;
  if (i > 0 && i % 7 === 3) { feature = FLAG_TUNNEL; featureLen = 360 + rng() * 160; }
  else if (i > 0 && i % 11 === 5) { feature = FLAG_BRIDGE; featureLen = 420 + rng() * 180; }
  else if (i > 0 && i % 9 === 7) { feature = FLAG_ONCOMING; }

  const startS = generated;
  appendSegment(straightLen, 0);
  if (feature === FLAG_TUNNEL || feature === FLAG_BRIDGE) {
    markFeature(generated - featureLen * 0.5, featureLen, feature);
  } else if (feature === FLAG_ONCOMING) {
    markFeature(startS - 420, 1200, FLAG_ONCOMING);
  }

  // Steigungsziel gelegentlich neu waehlen
  if (rng() < 0.42) setSlopeTarget((rng() - 0.5) * 0.11);

  // Kurventyp
  const kind = rng();
  const dir = rng() < 0.5 ? 1 : -1;
  if (kind < 0.30) {
    // langer Sweeper (Autobahnbogen)
    const radius = 680 + rng() * 380;
    const angle = 0.40 + rng() * 0.45;
    appendSegment(radius * angle, dir / radius);
  } else if (kind < 0.62) {
    // mittlere Kurve
    const radius = 470 + rng() * 200;
    const angle = 0.26 + rng() * 0.32;
    appendSegment(radius * angle, dir / radius);
  } else if (kind < 0.78) {
    // enge Kurve
    const radius = 400 + rng() * 90;
    const angle = 0.22 + rng() * 0.22;
    appendSegment(radius * angle, dir / radius);
  } else if (kind < 0.92) {
    // Schikane: links-rechts oder rechts-links
    const radius = 450 + rng() * 90;
    const angle = 0.14 + rng() * 0.10;
    appendSegment(radius * angle, dir / radius);
    appendSegment(55 + rng() * 40, 0);
    appendSegment(radius * angle, -dir / radius);
  } else {
    // Gerade mit leichter Biegung
    const radius = 900 + rng() * 500;
    appendSegment(260 + rng() * 200, dir / radius);
  }

  // Uebergangsgerade
  appendSegment(70 + rng() * 110, 0);
}

export function ensureRoad(s) {
  const need = s + 900;
  while (generated < need) generateNextSection();
}

function cellIndex(s) {
  const i = Math.floor(s / TABLE_STEP);
  return i < 0 ? 0 : i;
}

export function wrapS(s) { return s < 0 ? 0 : s; }

export function sampleRoad(s, target) {
  ensureRoad(s);
  const out = target || scratch;
  const fpos = s / TABLE_STEP;
  const i = Math.max(0, Math.floor(fpos));
  const f = fpos - i;
  const j = i + 1 < X.length ? i + 1 : i;
  out.x = X[i] + (X[j] - X[i]) * f;
  out.y = Y[i] + (Y[j] - Y[i]) * f;
  out.z = Z[i] + (Z[j] - Z[i]) * f;
  out.h = H[i] + (H[j] - H[i]) * f;
  out.kappa = K[i] + (K[j] - K[i]) * f;
  out.slope = SL[i] + (SL[j] - SL[i]) * f;
  out.banking = Math.max(-0.055, Math.min(0.055, out.kappa * 5.4));
  out.s = s;
  return out;
}

export function curvatureAt(s) {
  ensureRoad(s);
  return K[Math.min(K.length - 1, cellIndex(s))];
}

export function slopeAt(s) {
  ensureRoad(s);
  return SL[Math.min(SL.length - 1, cellIndex(s))];
}

export function bankingAt(s) {
  const k = curvatureAt(s);
  return Math.max(-0.055, Math.min(0.055, k * 5.4));
}

// Groesste Kruemmung (betragsmaessig) auf den naechsten `dist` Metern
export function maxCurvatureAhead(s, dist, step = 12) {
  ensureRoad(s + dist);
  let worst = 0;
  for (let d = 0; d <= dist; d += step) {
    const k = K[Math.min(K.length - 1, cellIndex(s + d))];
    if (Math.abs(k) > Math.abs(worst)) worst = k;
  }
  return worst;
}

// Durchschnittliche Kruemmung auf den naechsten `dist` Metern (Kurvenvorschau)
export function curvatureAhead(s, dist, step = 12) {
  let sum = 0;
  let n = 0;
  for (let d = 0; d <= dist; d += step) { sum += curvatureAt(s + d); n++; }
  return n ? sum / n : 0;
}

// ---------- Feature-Abfragen ----------
export function flagsAt(s) {
  ensureRoad(s);
  return FEAT[Math.min(FEAT.length - 1, cellIndex(s))] || 0;
}
export function inTunnel(s) { return (flagsAt(s) & FLAG_TUNNEL) !== 0; }
export function onBridge(s) { return (flagsAt(s) & FLAG_BRIDGE) !== 0; }
export function hasOncoming(s) { return (flagsAt(s) & FLAG_ONCOMING) !== 0; }

const DISTRICT_KINDS = ['downtown', 'residential', 'industrial', 'harbor'];
export function districtAt(s) {
  ensureRoad(s);
  return DISTRICT_KINDS[DISTRICTS[Math.min(DISTRICTS.length - 1, cellIndex(s))] || 0] || 'downtown';
}

// Naechste Stelle mit einem Flag suchen (fuer Ankuendigungen/Schilder)
export function findFeatureAhead(s, flag, maxDist = 1200) {
  ensureRoad(s + maxDist);
  const from = cellIndex(s);
  const to = Math.min(FEAT.length - 1, cellIndex(s + maxDist));
  for (let i = from; i <= to; i++) {
    if ((FEAT[i] & flag) !== 0) return i * TABLE_STEP;
  }
  return -1;
}

export function tunnelDistanceAhead(s, maxDist = 400) {
  const found = findFeatureAhead(s, FLAG_TUNNEL, maxDist);
  return found < 0 ? Infinity : found - s;
}

// ---------- Weltkoordinaten ----------
export function roadToWorld(s, lateral, height, target) {
  const out = target || {};
  const r = sampleRoad(s, scratchWorld);
  const sin = Math.sin(r.h);
  const cos = Math.cos(r.h);
  out.x = r.x + lateral * cos;
  out.z = r.z - lateral * sin;
  out.y = r.y + (height || 0) + lateral * Math.sin(r.banking) * 0.6;
  out.h = r.h;
  out.slope = r.slope;
  out.kappa = r.kappa;
  out.banking = r.banking;
  return out;
}

const scratchWorld = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };

// Umkehrung: Weltpunkt -> Strecke (lokale Suche ab sHint)
export function projectToRoad(sHint, wx, wz) {
  let bestS = sHint;
  let bestD = Infinity;
  const probe = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
  for (let iter = 0; iter < 3; iter++) {
    const span = iter === 0 ? 18 : iter === 1 ? 4.5 : 1.6;
    const steps = 8;
    for (let k = -steps; k <= steps; k++) {
      const s = bestS + (k / steps) * span;
      const r = sampleRoad(s, probe);
      const dx = wx - r.x;
      const dz = wz - r.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; bestS = s; }
    }
  }
  const r = sampleRoad(bestS, probe);
  const cos = Math.cos(r.h);
  const sin = Math.sin(r.h);
  const lateral = (wx - r.x) * cos - (wz - r.z) * sin;
  return { s: bestS, lateral, y: r.y, h: r.h };
}

// Fuer Tests: Anzahl erzeugter Meter
export function generatedLength() { return generated; }
