import * as THREE from 'three';

// 3D-Modelle der Hindernisse und Extras. Jede Funktion baut eine Gruppe und
// liefert sie samt beweglicher Teile zurueck (fuer Animation und Aufraeumen).

export const DRONE_COLORS = [0xff2ec4, 0xff3b2f, 0xffb300];
export const PICKUP_COLOR = 0x39ff14;
export const PICKUP_RING = 0x00f0ff;
export const SHIELD_COLOR = 0x00f0ff;
export const MAGNET_COLOR = 0xc77dff;

function mat(color, emissive, intensity, metalness, roughness) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: emissive === undefined ? color : emissive,
    emissiveIntensity: intensity === undefined ? 1.6 : intensity,
    metalness: metalness === undefined ? 0.5 : metalness,
    roughness: roughness === undefined ? 0.4 : roughness
  });
}

// Quadcopter-Drohne: Rumpf, 4 Arme, Rotoren, Sensorauge, Landekufen
export function buildDrone(zone) {
  const g = new THREE.Group();
  const color = DRONE_COLORS[Math.min(Math.max(zone, 1), 3) - 1];
  const frameMat = mat(0x181830, 0x000000, 0, 0.7, 0.35);
  const darkMat = mat(0x0b0b18, 0x000000, 0, 0.6, 0.5);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.54), darkMat);
  body.castShadow = true;
  g.add(body);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mat(color, color, 2.6, 0.4, 0.3));
  core.position.y = 0.15;
  g.add(core);

  const skidGeo = new THREE.BoxGeometry(0.34, 0.04, 0.08);
  for (const sx of [-0.18, 0.18]) {
    const skid = new THREE.Mesh(skidGeo, darkMat);
    skid.position.set(sx, -0.14, 0);
    g.add(skid);
  }

  const armGeo = new THREE.BoxGeometry(1.55, 0.05, 0.09);
  const bladeGeo = new THREE.BoxGeometry(0.85, 0.015, 0.14);
  const bladeMat = mat(0x1c1c30, 0x000000, 0, 0.5, 0.6);
  const hubGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.09, 8);
  const hubMat = mat(0x2c2c48, 0x000000, 0, 0.8, 0.3);
  const rotors = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const arm = new THREE.Mesh(armGeo, frameMat);
    arm.position.set(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75);
    arm.rotation.y = -a;
    g.add(arm);

    const rotor = new THREE.Group();
    rotor.position.set(Math.cos(a) * 1.35, 0.07, Math.sin(a) * 1.35);
    const b1 = new THREE.Mesh(bladeGeo, bladeMat);
    rotor.add(b1);
    const b2 = new THREE.Mesh(bladeGeo, bladeMat);
    b2.rotation.y = Math.PI / 2;
    rotor.add(b2);
    g.add(rotor);
    rotors.push(rotor);

    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(Math.cos(a) * 1.35, 0.05, Math.sin(a) * 1.35);
    g.add(hub);
  }

  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
  blink.position.y = -0.13;
  g.add(blink);
  return { group: g, rotors, blink };
}

// Strassensperre (Bake), die seitlich ueber die Fahrbahn wandert
export function buildBarrier() {
  const g = new THREE.Group();
  const barMat = mat(0x1a0d0d, 0xcc2222, 1.4, 0.3, 0.5);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 0.35), barMat);
  bar.position.y = 0.75;
  g.add(bar);
  const legMat = mat(0x14141f, 0x000000, 0, 0.7, 0.4);
  for (const sx of [-1.3, 1.3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.4), legMat);
    leg.position.set(sx, 0.37, 0);
    g.add(leg);
  }
  const warn = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb300 }));
  warn.position.y = 1.0;
  g.add(warn);
  return { group: g, warn };
}

// Pendelarm, der ueber die Fahrbahn schwingt
export function buildPendulum() {
  const g = new THREE.Group();
  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.28, 12),
    mat(0x220a0a, 0xff2244, 2.6, 0.3, 0.4)
  );
  arm.position.set(0, 0.95, -6);
  g.add(arm);
  const pivot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 1.8, 10),
    mat(0x101018, 0x000000, 0, 0.8, 0.35)
  );
  pivot.position.y = 0.9;
  g.add(pivot);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
  light.position.set(0, 1.0, -12);
  g.add(light);
  return { group: g, light };
}

// Laser-Gate: Reihe roter Strahlen mit einer Luecke
export function buildLaserGate(beams, colors) {
  const g = new THREE.Group();
  const pillarMat = mat(0x14141f, 0x000000, 0, 0.8, 0.35);
  const beamMat = mat(0x33000a, 0xff2244, 2.4, 0.3, 0.4);
  for (const sx of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.2, 0.5), pillarMat);
    pillar.position.set(sx * (beams.width / 2 + 0.4), 1.6, 0);
    g.add(pillar);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(beams.width + 1.3, 0.25, 0.4), pillarMat);
  top.position.y = 3.2;
  g.add(top);
  for (const b of beams.list) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.16, 0.5), beamMat);
    mesh.position.set(b.center, 0.95, 0);
    g.add(mesh);
  }
  return { group: g, beamMat };
}

// Energie-Pickup und Powerups (Schild, Magnet)
export function buildPickup(kind) {
  const g = new THREE.Group();
  const color = kind === 'shield' ? SHIELD_COLOR : kind === 'magnet' ? MAGNET_COLOR : PICKUP_COLOR;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat(color, color, 2.2, 0.4, 0.3));
  g.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.8, 0.06, 8, 24),
    mat(kind === 'pickup' ? PICKUP_RING : color, kind === 'pickup' ? PICKUP_RING : color, 1.7, 0.4, 0.3)
  );
  ring.rotation.x = Math.PI / 2.4;
  g.add(ring);
  return { group: g, ring, core };
}

// Glatteis-/Oelfleck
export function buildSlick() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 20),
    new THREE.MeshStandardMaterial({ color: 0x0b0b14, roughness: 1, metalness: 0, transparent: true, opacity: 0.9 })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  g.add(disc);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.07, 8, 24),
    mat(0x2266ff, 0x2266ff, 1.6, 0.4, 0.3)
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);
  return { group: g, ring };
}
