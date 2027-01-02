// Fahrzeugphysik – Fahrradmodell mit nichtlinearen Reifenkraeften (ISO-Konvention).
//
// Koordinaten im Fahrzeug: x = vorwaerts, y = links, Gieren positiv = links.
// Weltkoordinaten wie road.js: vorwaerts = (-sin h, -cos h), links = (-cos h, sin h).
//
// Zustand:
//   s      Streckenmeter
//   lat    lateraler Versatz in Fahrtrichtung RECHTS (wie road.js, 0 = Mitte)
//   psi    Gierwinkel relativ zur Fahrbahntangente (positiv = Nase links)
//   vwx,vwz  Weltgeschwindigkeit (bleibt ohne Kraefte erhalten -> Fliehkraft
//            entsteht von selbst, wenn sich die Fahrbahn unter dem Auto wegkruemmt)
//   r      Gierrate (rad/s, positiv = links)
//
// Alle Kraefte in N, Momente in Nm, Winkel in rad.

import { sampleRoad, DRIVE_MIN, DRIVE_MAX } from './road.js';

const G = 9.81;
const RHO = 1.225;
const STEER_SMOOTH = 6;         // 1/s: Tastatur/Knoepfe (0 oder 1) bis zum Vollausschlag
const STEER_ANALOG_GAIN = 26;   // 1/s: analoges Wischen braucht rund 40 ms bis voll
const STEER_ANALOG_FALL = 12;   // 1/s: Ruecklauf beim Loslassen rund 85 ms
const GRIP_USE = 0.72;     // Anteil der Nennhaftung, den voller Einschlag anfordert

// atanh(GRIP_USE)/B: Schlupfwinkel, bei dem der Reifen diesen Anteil uebertraegt.
function slipFor(use, tireB) {
  return Math.atanh(use) / tireB;
}

export class VehiclePhysics {
  constructor(spec) {
    this.spec = spec;
    this.reset();
  }

  setSpec(spec) {
    this.spec = spec;
    this.reset();
  }

  reset(s = 0, lat = 6.1) {
    this.s = s;
    this.lat = lat;
    this.psi = 0;
    this.vwx = 0;
    this.vwz = 0;
    this.r = 0;
    this.steer = 0;
    this.steerInput = 0;
    this.braking = false;
    this.handbrake = false;
    this.throttle = 0;
    this.boost = 50;
    this.boosting = false;
    this.slippery = 0;
    this.wall = false;
    this.wallCooldown = 0;
    this.wheelSpin = 0;
    this.lockup = 0;
    this.impact = 0;
    this.lateralG = 0;
    this.longG = 0;
    this.surfaceGrip = 1;
    this.drifting = false;
    this.slipAngleFront = 0;
    this.slipAngleRear = 0;
    this.speed = 0;      // Laengsgeschwindigkeit (m/s)
    this.speedSide = 0;  // Quergeschwindigkeit links positiv (m/s)
    this.wheelAngle = 0;
  }

  get speedKmh() { return this.speed * 3.6; }

  // Lenkwinkel-Grenze. Die frueher verwendete Formel atan(L*a/v^2) unterstellt,
  // dass die Querkraft allein aus dem Einschlag entsteht – dieses Reifenmodell
  // braucht dafuer aber Schlupfwinkel an beiden Achsen (tanh-Kennlinie). Bei
  // 250 km/h kam so nur etwa ein halbes Grad Einschlag heraus, der Wagen schob
  // ueber die Vorderachse und lief in jeder Kurve nach aussen an die Wand.
  // Richtig ist die Summe aus geometrischem Anteil und beiden Schlupfwinkeln:
  //   delta = L * a / v^2 + alpha_vorn + alpha_hinten
  // Der Einschlag fordert damit immer rund 72 % der verfuegbaren Haftung an –
  // genug fuer jede Kurve, ohne dass voller Einschlag sofort am Limit klebt.
  maxSteerAt(speed) {
    const spec = this.spec;
    const v = Math.abs(speed);
    if (v < 3) return spec.steerLock;
    const aNom = ((spec.gripFront + spec.gripRear) * 0.5) * (G + (spec.downforce * v * v) / spec.mass);
    const aTarget = aNom * GRIP_USE;
    const alpha = slipFor(GRIP_USE, spec.tireB);
    const delta = (spec.wheelbase * aTarget) / (v * v) + 2 * alpha;
    return Math.max(spec.steerLock * 0.05, Math.min(spec.steerLock, delta));
  }

  step(dt, input) {
    const spec = this.spec;
    const m = spec.mass;
    const road = sampleRoad(this.s, roadScratch);
    const h = road.h;
    const kappa = road.kappa;
    const slope = road.slope;

    // ---------- Heading und Basisvektoren ----------
    const H = h + this.psi;
    const sinH = Math.sin(H);
    const cosH = Math.cos(H);
    // vorwaerts f, links l (in der x/z-Ebene)
    const fx = -sinH, fz = -cosH;
    const lx = -cosH, lz = sinH;

    // ---------- Weltgeschwindigkeit -> Fahrzeugkoordinaten ----------
    let vx = this.vwx * fx + this.vwz * fz;   // vorwaerts
    let vy = this.vwx * lx + this.vwz * lz;   // links
    const absV = Math.abs(vx);
    const vDen = Math.max(absV, 0.8);

    // ---------- Eingaben ----------
    // Analoger Wert (Wischen, Neigung) hat Vorrang vor Tastatur und Knoepfen,
    // die nur 0 oder 1 liefern. Damit der Wagen bei Tempo nicht springt, baut
    // sich die Lenkeingabe ueber rund 0,17 s auf und wieder ab.
    let steerCmd = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const analog = typeof input.steer === 'number' && isFinite(input.steer);
    if (analog) steerCmd = Math.max(-1, Math.min(1, input.steer));
    // Analoge Eingaben folgen dem Daumen schnell, laufen beim Loslassen aber
    // weich zurueck. Vorher lief beides ueber die langsame Tastatur-Rampe und
    // wurde zusaetzlich in der Eingabe gefiltert – der Wagen reagierte spaet
    // und schaukelte dann nach.
    const growing = Math.abs(steerCmd) > Math.abs(this.steerInput);
    const rate = analog ? (growing ? STEER_ANALOG_GAIN : STEER_ANALOG_FALL) : STEER_SMOOTH;
    const smoothStep = rate * dt;
    this.steerInput += Math.max(-smoothStep, Math.min(smoothStep, steerCmd - this.steerInput));
    const steerTarget = this.steerInput * this.maxSteerAt(absV);
    const steerRate = spec.steerRate * (1 - Math.min(0.5, absV / 90));
    const maxStep = steerRate * dt;
    this.steer += Math.max(-maxStep, Math.min(maxStep, steerTarget - this.steer));

    this.boosting = !!input.boost && this.boost > 0.5 && vx > 1;
    this.braking = !!input.brake;
    this.handbrake = !!input.handbrake;
    const throttle = this.braking ? 0 : this.boosting ? 1 : input.forward ? 1 : 0.35;
    this.throttle = throttle;

    // ---------- Nitro ----------
    if (this.boosting) this.boost = Math.max(0, this.boost - dt * 14);
    else this.boost = Math.min(100, this.boost + dt * 3.2);

    // ---------- Untergrund ----------
    let muScale = this.surfaceGrip;
    if (this.slippery > 0) {
      this.slippery = Math.max(0, this.slippery - dt);
      muScale *= 0.4;
    }

    // ---------- Achslasten ----------
    const downforce = spec.downforce * vx * vx;
    const FzTotal = m * G * Math.cos(slope) + downforce;
    const L = spec.wheelbase;
    const a = spec.cgFront;
    const b = L - a;
    const transfer = (m * this.longG * spec.cgHeight) / L;
    let FzFront = FzTotal * (b / L) - transfer;
    let FzRear = FzTotal * (a / L) + transfer;
    const minFz = 0.12 * m * G * 0.5;
    FzFront = Math.max(minFz, FzFront);
    FzRear = Math.max(minFz, FzRear);

    // ---------- Reifen (Schraeglaufwinkel) ----------
    this.slipAngleFront = Math.atan2(vy + a * this.r, vDen) - this.steer * (vx >= 0 ? 1 : -1);
    this.slipAngleRear = Math.atan2(vy - b * this.r, vDen);

    const B = spec.tireB;
    const C = spec.tireC;
    const peakF = spec.gripFront * muScale * FzFront;
    const peakR = spec.gripRear * muScale * FzRear;

    const tireForce = (alpha, peak) => {
      const t = Math.tanh(B * alpha);
      const over = Math.max(0, Math.abs(alpha) - 0.16);
      const fall = 1 - Math.min(0.34, over * (1.9 - C * 0.5) * 3.2);
      return -peak * t * fall;
    };

    let FyFront = tireForce(this.slipAngleFront, peakF);
    let FyRear = tireForce(this.slipAngleRear, peakR);
    // Handbremse loest nur einen kontrollierten Haftungsverlust aus
    if (this.handbrake) FyRear *= 0.58;

    // ---------- Laengskraefte ----------
    // Reibbeiwert der Antriebsachse (laengs); getrennt von der Seitenfuehrung,
    // damit Leistung sauber ausgenutzt wird und nicht an der Traktionsgrenze haengt.
    const maxSpeed = spec.vmax || 300 / 3.6;

    let Fdrive = 0;
    if (!this.handbrake && throttle > 0) {
      const powerLimit = spec.power / Math.max(absV, 6);
      let Fmax = Math.min(spec.maxDriveForce, powerLimit);
      if (this.boosting) Fmax *= 1.6;
      // Drehzahlbegrenzer: ueber vmax faellt die Antriebskraft ab
      if (absV > maxSpeed) Fmax *= Math.max(0, 1 - (absV - maxSpeed) / (maxSpeed * 0.07));
      Fdrive = Fmax * throttle;
      const drivePeak = (spec.drive === 'AWD'
        ? (spec.gripFront + spec.gripRear) * 0.5 * muScale * FzTotal
        : spec.gripRear * 1.12 * muScale * FzRear);
      // Reifen vertragen etwas mehr Laengs- als Seitenkraft
      if (Fdrive > drivePeak * 1.15) {
        this.wheelSpin = Math.min(1, (Fdrive - drivePeak * 1.15) / Math.max(drivePeak, 1));
        Fdrive = drivePeak * 1.15;
      } else {
        this.wheelSpin = 0;
      }
    }

    let Fbrake = 0;
    if (this.braking || this.handbrake) {
      const want = this.handbrake ? spec.brakeForce * 0.3 : spec.brakeForce;
      const frontLimit = spec.gripFront * muScale * FzFront * 1.12;
      const rearLimit = spec.gripRear * muScale * FzRear * 1.06;
      const maxBrake = frontLimit / spec.brakeBias + rearLimit / (1 - spec.brakeBias);
      const limited = Math.min(want, maxBrake);
      Fbrake = limited;
      this.lockup = Math.min(1, Math.max(0, (want - limited) / Math.max(want, 1)));
      if (this.lockup > 0.3) {
        FyFront *= 0.66;
        FyRear *= 0.55;
      }
    } else {
      this.lockup = 0;
    }

    const Fdrag = 0.5 * RHO * spec.dragCdA * vx * Math.abs(vx);
    const Froll = spec.rollResist * m * G * Math.cos(slope) * (vx >= 0 ? 1 : -1);
    const Fgrade = m * G * Math.sin(slope);
    const sign = vx >= 0 ? 1 : -1;
    const cosD = Math.cos(this.steer);
    const sinD = Math.sin(this.steer);

    // ---------- Beschleunigungen (ISO) ----------
    const ax = (Fdrive - Fbrake * sign - Fdrag - Froll - Fgrade - FyFront * sinD) / m;
    const ayBody = (FyFront * cosD + FyRear) / m;     // links positiv, ohne Coriolis
    let rDot = (a * FyFront * cosD - b * FyRear) / spec.inertia;

    // ---------- Stabilitaetsregelung (ESC) ----------
    // Ein Fahrstabilitaetsprogramm bremst einzelne Raeder und erzeugt ein
    // gegenwirkendes Giermoment, sobald das Heck ausbricht. So bleibt ein Drift
    // beherrschbar und endet nicht im unkontrollierten Dreher.
    const slide = Math.abs(this.slipAngleRear);
    if (slide > 0.09) {
      const over = Math.min(1, (slide - 0.09) / 0.38);
      // Grunddaempfung: je hoeher driftAssist, desto frueher und staerker greift ESC
      const baseDamp = 0.5 + spec.driftAssist * 2.6;
      // Waehrend der Handbremse darf das Heck ausbrechen, aber nicht unbegrenzt
      const damp = this.handbrake ? baseDamp * 0.55 : baseDamp;
      rDot -= this.r * damp * over;
      // Gegenlenken (Lenkung gegen die Gierrichtung) wirkt zusaetzlich stabilisierend
      if (this.steer * this.r < 0) rDot -= this.r * over * 1.6;
      // Notbremse gegen Dreher: ab ~30 Grad Schraeglauf wird der Gierwinkel gehalten
      if (slide > 0.52) rDot -= this.r * 4.5;
    }

    // ---------- Integration ----------
    // Koerpergeschwindigkeit inkl. Coriolis (Fahrzeug dreht sich)
    vx += ax * dt;
    vy += (ayBody - vx * this.r) * dt;
    this.r += rDot * dt;

    this.r = Math.max(-4.5, Math.min(4.5, this.r));
    vy = Math.max(-45, Math.min(45, vy));
    if (vx < 0) { vx = 0; vy *= 0.5; this.r *= 0.5; }

    // zurück in die Welt
    this.vwx = fx * vx + lx * vy;
    this.vwz = fz * vx + lz * vy;

    // Gierwinkel relativ zur Fahrbahn
    this.psi += this.r * dt;
    if (Math.abs(this.psi) > 1.35) {
      this.psi = Math.sign(this.psi) * 1.35;
      this.r *= 0.4;
    }

    // Streckenfortschritt und lateraler Versatz (rechts positiv)
    const sinR = Math.sin(h);
    const cosR = Math.cos(h);
    const sDot = -(this.vwx * sinR + this.vwz * cosR);
    const latDot = -(this.vwx * -cosR + this.vwz * sinR);
    this.s += Math.max(0, sDot) * dt;
    this.lat += latDot * dt;

    // ---------- Diagnose ----------
    this.longG = ax;
    this.lateralG = ayBody / G;
    this.speed = vx;
    this.speedSide = vy;
    this.drifting = Math.abs(this.slipAngleRear) > 0.14 || Math.abs(vy) > 3.0;
    this.wheelAngle += (vx / 0.42) * dt;

    // ---------- Wandkontakt ----------
    this.wall = false;
    if (this.wallCooldown > 0) this.wallCooldown = Math.max(0, this.wallCooldown - dt);
    const rMin = DRIVE_MIN + 0.75;
    const rMax = DRIVE_MAX - 0.75;
    if (this.lat < rMin) {
      this.lat = rMin;
      this.hitWall(dt, +1, h);
    } else if (this.lat > rMax) {
      this.lat = rMax;
      this.hitWall(dt, -1, h);
    }

    return this;
  }

  // dir = +1: linke Wand (lat zu klein), -1: rechte Wand
  hitWall(dt, dir, h) {
    // Wandnormale zeigt nach innen (in die Fahrbahn)
    const sinH = Math.sin(h);
    const cosH = Math.cos(h);
    const nx = dir * -cosH;
    const nz = dir * sinH;
    const vn = this.vwx * nx + this.vwz * nz;
    // Kontakt nur einmal je halbe Sekunde melden. Vorher stand wall in jedem
    // Simulationsschritt auf true, solange der Wagen an der Leitplanke schliff:
    // 60-fache Kombo-Halbierung, 60-facher Knall und Dauer-Flash pro Sekunde.
    if (this.wallCooldown <= 0) {
      this.wall = true;
      this.wallCooldown = 0.5;
    }
    if (vn > 0) {
      const bounce = 0.28;
      this.vwx -= nx * vn * (1 + bounce);
      this.vwz -= nz * vn * (1 + bounce);
      if (vn > 2.2) {
        this.impact = Math.max(this.impact, Math.min(1.6, vn / 14));
        const keep = Math.max(0.52, 1 - vn * 0.035);
        this.vwx *= keep;
        this.vwz *= keep;
      }
    }
    // Schleifen an der Leitplanke bremst, darf aber nicht festkleben: vorher
    // blieben nach einer Sekunde Kontakt nur 19 % des Tempos uebrig.
    if (this.speed > 2) {
      const k = 1 - Math.min(0.2, 0.9 * dt);
      this.vwx *= k;
      this.vwz *= k;
    }
    this.r *= 0.75;
    this.psi *= 0.9;
  }
}

const roadScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
