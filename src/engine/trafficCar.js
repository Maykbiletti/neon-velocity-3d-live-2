import * as THREE from 'three';

// Verkehrsfahrzeug: Karosserieform je Typ, Raeder, Scheiben, Lichter, Blinker.
// Jedes Fahrzeug nutzt eigene Materialien (Farbe, Blinkzustand) — die Anzahl ist
// durch das rollierende Verkehrsfenster begrenzt (ca. 16 Fahrzeuge).

const SHARED = new Map();

function shared(key, make) {
  if (!SHARED.has(key)) SHARED.set(key, make());
  return SHARED.get(key);
}

function box(w, h, d) {
  return shared('box', () => new THREE.BoxGeometry(1, 1, 1));
}

function wheelGeo() {
  return shared('wheel', () => {
    const g = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12);
    g.rotateZ(Math.PI / 2);
    return g;
  });
}

function rimGeo() {
  return shared('rim', () => {
    const g = new THREE.CylinderGeometry(0.19, 0.19, 0.24, 8);
    g.rotateZ(Math.PI / 2);
    return g;
  });
}

function tireMat() {
  return shared('tire', () => new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.95 }));
}

function rimMat() {
  return shared('rimMat', () => new THREE.MeshStandardMaterial({ color: 0x9aa2b0, metalness: 0.85, roughness: 0.3 }));
}

function glassMat() {
  return shared('glass', () => new THREE.MeshPhysicalMaterial({
    color: 0x0b1018, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.82, envMapIntensity: 1.2
  }));
}

// Karosserieprofil je Typ: Laenge, Breite, Hoehe, Dachlaenge, Dachposition, Bodenfreiheit
const SHAPES = {
  compact: { L: 4.0, W: 1.78, bodyH: 0.62, cabinL: 2.0, cabinH: 0.56, cabinZ: 0.12, hoodL: 1.05, clearance: 0.28 },
  sedan: { L: 4.7, W: 1.86, bodyH: 0.64, cabinL: 2.3, cabinH: 0.54, cabinZ: 0.16, hoodL: 1.35, clearance: 0.3 },
  suv: { L: 4.9, W: 2.0, bodyH: 0.84, cabinL: 2.6, cabinH: 0.66, cabinZ: 0.18, hoodL: 1.2, clearance: 0.42 },
  van: { L: 5.6, W: 2.05, bodyH: 0.92, cabinL: 3.6, cabinH: 0.86, cabinZ: 0.35, hoodL: 0.85, clearance: 0.38 },
  sport: { L: 4.3, W: 1.9, bodyH: 0.55, cabinL: 1.7, cabinH: 0.44, cabinZ: 0.2, hoodL: 1.35, clearance: 0.22 }
};

export function createTrafficCar(type, paintHex, scene) {
  const shape = SHAPES[type.id] || SHAPES.sedan;
  const group = new THREE.Group();
  const unit = box();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintHex, metalness: 0.62, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.15, envMapIntensity: 1.1
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x14161c, metalness: 0.55, roughness: 0.55 });
  const glass = glassMat();

  const add = (geo, mat, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = false;
    group.add(m);
    return m;
  };

  // Unterbau / Schuerze
  const underY = shape.clearance;
  add(unit, trimMat, 0, underY, 0, shape.W * 0.94, 0.24, shape.L * 0.96);
  // Hauptkarosserie
  const bodyY = underY + shape.bodyH / 2;
  add(unit, bodyMat, 0, bodyY, 0, shape.W, shape.bodyH, shape.L);
  // Motorhaube (vorne = -z)
  const hoodZ = -(shape.L / 2 - shape.hoodL / 2);
  add(unit, bodyMat, 0, underY + shape.bodyH + 0.02, hoodZ, shape.W * 0.94, 0.08, shape.hoodL);
  // Kofferraum / Heckabschluss
  const trunkL = Math.max(0.7, shape.L * 0.2);
  add(unit, bodyMat, 0, underY + shape.bodyH + 0.02, shape.L / 2 - trunkL / 2, shape.W * 0.94, 0.08, trunkL);
  // Fahrgastzelle
  const cabinY = underY + shape.bodyH + shape.cabinH / 2;
  add(unit, glass, 0, cabinY, shape.cabinZ, shape.W * 0.86, shape.cabinH, shape.cabinL);
  // Dach
  add(unit, bodyMat, 0, underY + shape.bodyH + shape.cabinH, shape.cabinZ, shape.W * 0.88, 0.07, shape.cabinL * 0.94);
  // A- und C-Saeule
  const pillarMat = trimMat;
  for (const sx of [-1, 1]) {
    add(unit, pillarMat, sx * shape.W * 0.43, cabinY, shape.cabinZ - shape.cabinL / 2, 0.08, shape.cabinH * 0.96, 0.1);
    add(unit, pillarMat, sx * shape.W * 0.43, cabinY, shape.cabinZ + shape.cabinL / 2, 0.08, shape.cabinH * 0.96, 0.1);
    // Spiegel
    add(unit, bodyMat, sx * (shape.W / 2 + 0.08), underY + shape.bodyH + 0.14, shape.cabinZ - shape.cabinL / 2 - 0.05, 0.16, 0.1, 0.22);
  }
  // Stossstangen
  add(unit, trimMat, 0, underY + 0.14, -shape.L / 2 - 0.04, shape.W * 0.98, 0.26, 0.18);
  add(unit, trimMat, 0, underY + 0.14, shape.L / 2 + 0.04, shape.W * 0.98, 0.26, 0.18);
  // Kuehlergrill
  add(unit, trimMat, 0, underY + shape.bodyH * 0.62, -shape.L / 2 - 0.06, shape.W * 0.52, shape.bodyH * 0.34, 0.12);

  // Raeder
  const tire = tireMat();
  const rim = rimMat();
  const wheelY = 0.34;
  const wheelZf = -(shape.L / 2 - shape.hoodL * 0.55);
  const wheelZr = shape.L / 2 - shape.L * 0.2;
  const wheels = [];
  for (const sx of [-1, 1]) {
    for (const wz of [wheelZf, wheelZr]) {
      const w = new THREE.Mesh(wheelGeo(), tire);
      w.position.set(sx * (shape.W / 2 - 0.06), wheelY, wz);
      group.add(w);
      const hub = new THREE.Mesh(rimGeo(), rim);
      hub.position.set(sx * (shape.W / 2 - 0.05), wheelY, wz);
      group.add(hub);
      wheels.push(w);
    }
  }

  // Lichter
  const headMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, emissive: 0xdff2ff, emissiveIntensity: 2.6, roughness: 0.25 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x3a0208, emissive: 0xff2233, emissiveIntensity: 1.8, roughness: 0.3 });
  const lampY = underY + shape.bodyH * 0.7;
  const headLamps = [];
  const tailLamps = [];
  for (const sx of [-1, 1]) {
    const hl = add(unit, headMat, sx * shape.W * 0.33, lampY, -shape.L / 2 - 0.08, 0.4, 0.14, 0.1);
    headLamps.push(hl);
    const tl = add(unit, tailMat, sx * shape.W * 0.33, lampY + 0.04, shape.L / 2 + 0.08, 0.44, 0.13, 0.1);
    tailLamps.push(tl);
  }

  // Blinker (vorn und hinten) – je Seite ein eigenes Material, sonst koennten
  // links und rechts nie getrennt blinken.
  const blinkMatL = new THREE.MeshStandardMaterial({ color: 0x3a2400, emissive: 0xffa000, emissiveIntensity: 0.15, roughness: 0.4 });
  const blinkMatR = new THREE.MeshStandardMaterial({ color: 0x3a2400, emissive: 0xffa000, emissiveIntensity: 0.15, roughness: 0.4 });
  const blinkersL = [];
  const blinkersR = [];
  for (const sx of [-1, 1]) {
    const mat = sx < 0 ? blinkMatL : blinkMatR;
    const bf = add(unit, mat, sx * (shape.W / 2 + 0.03), lampY + 0.04, -shape.L / 2 + 0.18, 0.1, 0.12, 0.22);
    const br = add(unit, mat, sx * (shape.W / 2 + 0.03), lampY + 0.04, shape.L / 2 - 0.2, 0.1, 0.12, 0.22);
    if (sx < 0) { blinkersL.push(bf, br); } else { blinkersR.push(bf, br); }
  }

  // Kennzeichen
  add(unit, new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.6 }), 0, underY + 0.2, shape.L / 2 + 0.13, 0.62, 0.16, 0.04);

  scene.add(group);

  return {
    group,
    wheels,
    headLamps,
    tailLamps,
    tailMat,
    blinkMatL,
    blinkMatR,
    blinkersL,
    blinkersR,
    bodyMat,
    update(delta, brake, indicator, phase) {
      // Raeder drehen
      const spin = (this.speedRef || 0) * delta;
      for (const w of wheels) w.rotation.x += spin;
      // Bremslicht
      const target = brake > 0.5 ? 4.2 : 1.7;
      tailMat.emissiveIntensity += (target - tailMat.emissiveIntensity) * Math.min(1, delta * 10);
      // Blinker: Takt 1.4 Hz, seitenweise (links = indicator < 0)
      const on = Math.sin(phase * 9.0) > 0;
      const k = Math.min(1, delta * 20);
      const tl = indicator < 0 ? (on ? 3.6 : 0.1) : 0.05;
      const tr = indicator > 0 ? (on ? 3.6 : 0.1) : 0.05;
      blinkMatL.emissiveIntensity += (tl - blinkMatL.emissiveIntensity) * k;
      blinkMatR.emissiveIntensity += (tr - blinkMatR.emissiveIntensity) * k;
    },
    dispose() {
      // Geometrien sind geteilt; nur eigene Materialien freigeben
      bodyMat.dispose();
      headMat.dispose();
      tailMat.dispose();
      blinkMatL.dispose();
      blinkMatR.dispose();
      trimMat.dispose();
      group.removeFromParent();
    }
  };
}
