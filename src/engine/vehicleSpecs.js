// Fahrzeugdaten: Lackierungen und die drei Modelle mit eigenen physikalischen
// Parametern. Alle Werte in SI-Einheiten (kg, m, N, W, rad, m/s).

export const PAINTS = {
  blue: { color: 0x1c3faa, name: 'Blau' },
  red: { color: 0xb81d2f, name: 'Rot' },
  silver: { color: 0xb9c0cc, name: 'Silber' },
  green: { color: 0x1f8a4c, name: 'Grün' },
  gold: { color: 0xc9a227, name: 'Gold' },
  black: { color: 0x17191f, name: 'Schwarz' }
};

// Eigenschaften je Modell. Die Fahrzeuge unterscheiden sich in Masse, Leistung,
// Antrieb, Reifenhaftung, Lenkwinkel, Achsgeometrie und Bremsleistung.
export const VEHICLES = {
  phantom: {
    id: 'phantom',
    name: 'Phantom GT',
    tagline: 'Der Allrounder',
    drive: 'RWD',
    mass: 1320,
    power: 305000,            // W (Spitzenleistung)
    vmax: 258 / 3.6,          // m/s (Drehzahlbegrenzer, Endgeschwindigkeit)
    maxDriveForce: 8200,      // N (Traktionsgrenze)
    brakeForce: 15800,        // N
    brakeBias: 0.62,          // Anteil vorn
    steerLock: 0.58,          // rad bei Schrittgeschwindigkeit
    steerRate: 4.6,           // rad/s
    wheelbase: 2.62,
    cgFront: 1.22,            // Abstand CG -> Vorderachse
    cgHeight: 0.48,
    trackWidth: 1.62,
    downforce: 1.15,          // N pro (m/s)^2
    dragCdA: 0.72,            // m^2
    rollResist: 0.013,
    gripFront: 1.36,
    gripRear: 1.32,
    tireB: 7.6,               // Reifensteifigkeit (tanh-Faktor)
    tireC: 1.85,              // Formfaktor (Peak bei ca. 8 Grad)
    inertia: 1950,            // kg m^2 (Giertraegheit)
    driftAssist: 0.35,        // stabile Grundabstimmung
    // Optik
    stats: { speed: 8, accel: 8, handling: 8, brake: 8 },
    paint: 0x1c3faa
  },
  viper: {
    id: 'viper',
    name: 'Viper S',
    tagline: 'Leicht und bissig',
    drive: 'RWD',
    mass: 1080,
    power: 345000,
    vmax: 280 / 3.6,
    maxDriveForce: 9600,
    brakeForce: 14200,
    brakeBias: 0.6,
    steerLock: 0.68,
    steerRate: 6.4,
    wheelbase: 2.48,
    cgFront: 1.02,
    cgHeight: 0.42,
    trackWidth: 1.66,
    downforce: 1.35,
    dragCdA: 0.74,
    rollResist: 0.012,
    gripFront: 1.46,
    gripRear: 1.14,           // hecklastig und driftfreudig
    tireB: 8.6,
    tireC: 1.78,
    inertia: 1620,
    driftAssist: 0.12,
    stats: { speed: 8, accel: 10, handling: 10, brake: 8 },
    paint: 0xb81d2f
  },
  titan: {
    id: 'titan',
    name: 'Titan GT',
    tagline: 'Schwerer Langstreckenläufer',
    drive: 'AWD',
    mass: 1790,
    power: 445000,
    vmax: 300 / 3.6,
    maxDriveForce: 10200,
    brakeForce: 17600,        // absolut stark, aber grosse Masse => langer Bremsweg
    brakeBias: 0.6,
    steerLock: 0.5,
    steerRate: 3.8,
    wheelbase: 2.95,
    cgFront: 1.42,
    cgHeight: 0.54,
    trackWidth: 1.72,
    downforce: 1.55,
    dragCdA: 0.78,
    rollResist: 0.014,
    gripFront: 1.3,
    gripRear: 1.42,
    tireB: 7.0,
    tireC: 1.9,
    inertia: 2800,
    driftAssist: 0.55,
    stats: { speed: 10, accel: 8, handling: 6, brake: 6 },
    paint: 0x2a3550
  }
};

export const VEHICLE_ORDER = ['phantom', 'viper', 'titan'];

export function getVehicle(id) {
  return VEHICLES[id] || VEHICLES.phantom;
}

export function getPaint(id) {
  return PAINTS[id] ? PAINTS[id].color : PAINTS.blue.color;
}

// Bremsweg aus 100 km/h in Metern (theoretische Verzoegerung aus Bremskraft/Masse)
export function brakingDistance(spec, fromKmh = 100) {
  const v = fromKmh / 3.6;
  const a = spec.brakeForce / spec.mass;
  return (v * v) / (2 * a);
}

// Anzeige-Daten fuer das Menue: aus den echten Parametern abgeleitet
export function vehicleCard(spec) {
  const a = spec.brakeForce / spec.mass;
  const accel = spec.maxDriveForce / spec.mass;
  const powerPerMass = spec.power / spec.mass;
  const braking = brakingDistance(spec, 100);
  const grip = (spec.gripFront + spec.gripRear) / 2;
  const driftiness = Math.max(0, 1 - spec.gripRear / spec.gripFront);
  return {
    power: Math.round(spec.power / 1000) + ' kW',
    mass: spec.mass + ' kg',
    drive: spec.drive,
    accel,
    powerPerMass,
    braking,
    grip,
    driftiness,
    stats: spec.stats
  };
}

// Leistungsdaten als Textzeilen fuer das Menue
export function vehicleSpecLines(spec) {
  const card = vehicleCard(spec);
  return [
    ['Leistung', card.power],
    ['Masse', card.mass],
    ['Antrieb', card.drive],
    ['Bremsweg 100-0', Math.round(card.braking) + ' m'],
    ['Querbeschl. max', (card.grip * 9.81).toFixed(1) + ' m/s²'],
    ['Driftneigung', card.driftiness > 0.16 ? 'hoch' : card.driftiness > 0.08 ? 'mittel' : 'niedrig']
  ];
}
