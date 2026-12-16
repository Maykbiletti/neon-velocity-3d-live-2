// Fahrzeugtypen, Lacke und Zufallsgenerator fuer den Strassenverkehr.
// Eigene Datei, damit traffic.js auf die Fahrlogik beschraenkt bleibt.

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

export const TRAFFIC_PAINTS = [
  0x8a9099, 0x1e2a44, 0x7a1a22, 0x2c4a2e, 0xd8d8d8, 0x2a2a2e,
  0x35507a, 0xb07a1e, 0x556070, 0x6a1f5a, 0x1a1a20, 0x9aa4b0
];

export function pickTrafficType(rnd) {
  let acc = 0;
  for (const t of TRAFFIC_TYPES) {
    acc += t.weight;
    if (rnd <= acc) return t;
  }
  return TRAFFIC_TYPES[0];
}

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
