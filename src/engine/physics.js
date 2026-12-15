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
    this.braking = false;
    this.handbrake = false;
    this.throttle = 0;
    this.boost = 50;
    this.boosting = false;
    this.slippery = 0;
    this.wall = false;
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

  // Lenkwinkel: geschwindigkeitsabhaengig begrenzt (Ackermann) UND auf das
  // Haftungslimit. Ohne die zweite Grenze verlangt ein 7-Grad-Einschlag bei
  // 140 km/h rund 7 g Querbeschleunigung, die Reifen koennen 1,3 g – der Wagen
  // faehrt dann dauerhaft am Limit und schwimmt (gemessen in der Gierrate).
  maxSteerAt(speed) {
    const spec = this.spec;
    const v = Math.abs(speed);
    const ackermann = spec.steerLock / (1 + Math.pow(v / 21, 1.5) * 1.35);
    const grip = (spec.gripFront + spec.gripRear) * 0.5 * 0.85 * G;
    const gripLimit = v < 2 ? spec.steerLock : Math.atan((spec.wheelbase * grip) / (v * v));
    // Untergrenze bewusst klein (1,5 % des Einschlags): bei 180 km/h sind selbst
    // 8 % des Volleinschlags rund 4,5 g und damit weit ueber der Reifenhaftung.
    return Math.max(spec.steerLock * 0.015, Math.min(ackermann, gripLimit) * 1.35);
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
    const steerTarget = ((input.left ? 1 : 0) - (input.right ? 1 : 0)) * this.maxSteerAt(absV);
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
    this.wall = true;
    if (vn > 0) {
      const bounce = 0.22;
      this.vwx -= nx * vn * (1 + bounce);
      this.vwz -= nz * vn * (1 + bounce);
      if (vn > 2.2) {
        this.impact = Math.max(this.impact, Math.min(1.6, vn / 14));
        const keep = Math.max(0.52, 1 - vn * 0.035);
        this.vwx *= keep;
        this.vwz *= keep;
      }
    }
    if (this.speed > 2) {
      const k = 1 - Math.min(0.45, 1.6 * dt);
      this.vwx *= k;
      this.vwz *= k;
    }
    this.r *= 0.6;
    this.psi *= 0.86;
  }
}

const roadScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
