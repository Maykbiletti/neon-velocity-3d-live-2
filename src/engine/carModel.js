import * as THREE from 'three';

// Karosserieprofile der drei Fahrzeuge. Alle Koordinaten in Metern:
// x = quer (rechts positiv), y = hoch, z = laengs (vorne negativ, heck positiv).

export const MODELS = {
  phantom: {
    id: 'phantom',
    name: 'Phantom GT',
    desc: 'Ausgewogener Sportwagen',
    depth: 1.86,
    translateZ: -2.1,
    profile: [
      ['M', 0.0, 0.24], ['Q', 0.02, 0.64, 0.55, 0.62], ['Q', 0.98, 0.6, 1.35, 0.58],
      ['Q', 1.75, 0.97, 2.3, 0.99], ['L', 2.72, 0.99], ['Q', 3.18, 0.96, 3.42, 0.8],
      ['Q', 3.78, 0.7, 4.02, 0.66], ['L', 4.2, 0.6], ['L', 4.2, 0.2], ['L', 0.0, 0.2], ['C']
    ],
    canopy: { w: 1.42, h: 0.4, d: 1.95, y: 1.19, z: 0.2 },
    windshield: { w: 1.38, h: 0.34, d: 0.55, y: 1.17, z: -0.75, rx: -0.5 },
    wheelY: 0.42, wheelBase: 2.6, wheelZ: 1.3, trackHalf: 0.95,
    wingPos: [0, 1.12, 1.35], strutY: 0.95, mirrorY: 0.98, antennaY: 1.4,
    headY: 0.56, tailY: 0.55, splitterY: 0.28, diffY: 0.28,
    noseZ: -2.08, tailZ: 2.12, scale: 1, bodyY: 0,
    length: 4.3, width: 1.92
  },
  viper: {
    id: 'viper',
    name: 'Viper S',
    desc: 'Flach, lang, extrem',
    depth: 1.7,
    translateZ: -2.25,
    profile: [
      ['M', 0.0, 0.16], ['Q', 0.02, 0.5, 0.6, 0.48], ['Q', 1.1, 0.46, 1.6, 0.44],
      ['Q', 2.0, 0.8, 2.55, 0.82], ['L', 2.95, 0.82], ['Q', 3.4, 0.8, 3.65, 0.64],
      ['Q', 4.0, 0.55, 4.3, 0.5], ['L', 4.5, 0.44], ['L', 4.5, 0.14], ['L', 0.0, 0.14], ['C']
    ],
    canopy: { w: 1.34, h: 0.34, d: 1.8, y: 1.02, z: 0.15 },
    windshield: { w: 1.3, h: 0.28, d: 0.5, y: 1.0, z: -0.72, rx: -0.55 },
    wheelY: 0.36, wheelBase: 2.5, wheelZ: 1.32, trackHalf: 0.98,
    wingPos: [0, 0.98, 1.32], strutY: 0.84, mirrorY: 0.84, antennaY: 1.2,
    headY: 0.46, tailY: 0.46, splitterY: 0.22, diffY: 0.22,
    noseZ: -2.2, tailZ: 2.2, scale: 1.0, bodyY: -0.06,
    length: 4.5, width: 1.98
  },
  titan: {
    id: 'titan',
    name: 'Titan GT',
    desc: 'Breiter Strassenkreuzer',
    depth: 1.9,
    translateZ: -2.0,
    profile: [
      ['M', 0.0, 0.3], ['Q', 0.02, 0.62, 0.5, 0.6], ['L', 1.2, 0.58],
      ['Q', 1.5, 0.9, 1.9, 0.92], ['L', 2.4, 0.92], ['Q', 2.8, 0.9, 3.0, 0.74],
      ['L', 3.9, 0.7], ['L', 4.1, 0.62], ['L', 4.1, 0.26], ['L', 0.0, 0.26], ['C']
    ],
    canopy: { w: 1.5, h: 0.46, d: 1.85, y: 1.32, z: 0.15 },
    windshield: { w: 1.46, h: 0.38, d: 0.55, y: 1.3, z: -0.72, rx: -0.42 },
    wheelY: 0.48, wheelBase: 2.9, wheelZ: 1.28, trackHalf: 1.0,
    wingPos: [0, 1.28, 1.28], strutY: 1.08, mirrorY: 1.1, antennaY: 1.55,
    headY: 0.66, tailY: 0.64, splitterY: 0.34, diffY: 0.34,
    noseZ: -2.0, tailZ: 2.05, scale: 1.08, bodyY: 0,
    length: 4.5, width: 2.06
  }
};

function buildProfile(profile) {
  const s = new THREE.Shape();
  for (const p of profile) {
    if (p[0] === 'M') s.moveTo(p[1], p[2]);
    else if (p[0] === 'Q') s.quadraticCurveTo(p[1], p[2], p[3], p[4]);
    else if (p[0] === 'L') s.lineTo(p[1], p[2]);
    else if (p[0] === 'C') s.closePath();
  }
  return s;
}

// Baut das komplette Fahrzeugmodell. Rueckgabe: Gruppe + bewegliche Teile.
export function buildCarModel(modelId, paintColor) {
  const cfg = MODELS[modelId] || MODELS.phantom;
  const group = new THREE.Group();
  const wheels = [];
  const parts = {};

  // ---------- Karosserie ----------
  const bodyGeo = new THREE.ExtrudeGeometry(buildProfile(cfg.profile), {
    depth: cfg.depth, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05,
    bevelSegments: 3, curveSegments: 24
  });
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.translate(cfg.depth / 2, 0, cfg.translateZ);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: paintColor, metalness: 0.62, roughness: 0.24,
    clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.5
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.scale.setScalar(cfg.scale);
  body.position.y = cfg.bodyY;
  group.add(body);
  parts.body = body;

  // ---------- Glaeser ----------
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1226, metalness: 0.1, roughness: 0.04, transparent: true,
    opacity: 0.8, clearcoat: 1.0, envMapIntensity: 1.8
  });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(cfg.canopy.w, cfg.canopy.h, cfg.canopy.d), glassMat);
  canopy.position.set(0, cfg.canopy.y, cfg.canopy.z);
  group.add(canopy);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(cfg.windshield.w, cfg.windshield.h, cfg.windshield.d), glassMat);
  windshield.position.set(0, cfg.windshield.y, cfg.windshield.z);
  windshield.rotation.x = cfg.windshield.rx;
  group.add(windshield);
  // Seitenscheiben (dunkler, angedeutet)
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(cfg.canopy.w + 0.02, cfg.canopy.h * 0.62, cfg.canopy.d * 0.82), glassMat);
  sideGlass.position.set(0, cfg.canopy.y - 0.02, cfg.canopy.z);
  group.add(sideGlass);

  // ---------- A-Saeule / Dachrahmen ----------
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x161824, metalness: 0.7, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, cfg.canopy.h * 0.9, 0.1), pillarMat);
    p.position.set(side * cfg.canopy.w * 0.48, cfg.canopy.y, cfg.canopy.z - cfg.canopy.d * 0.44);
    group.add(p);
  }

  // ---------- Neon-Schweller ----------
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x001018, emissive: 0x00f0ff, emissiveIntensity: 2.2 });
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, cfg.length * 0.78), skirtMat);
    skirt.position.set(side * (cfg.width * 0.48), 0.24, 0);
    group.add(skirt);
  }

  // ---------- Frontsplitter und Diffusor ----------
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0a0a18, metalness: 0.82, roughness: 0.32 });
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(cfg.width * 0.82, 0.1, 0.3), darkMat);
  splitter.position.set(0, cfg.splitterY, cfg.noseZ);
  group.add(splitter);
  const diff = new THREE.Mesh(new THREE.BoxGeometry(cfg.width * 0.74, 0.14, 0.35), darkMat);
  diff.position.set(0, cfg.diffY, cfg.tailZ - 0.12);
  group.add(diff);

  // ---------- Scheinwerfer mit Lichtkegel ----------
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd8fbff, emissiveIntensity: 3.4 });
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x9ff8ff, transparent: true, opacity: 0.1,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.1), hlMat);
    hl.position.set(side * cfg.width * 0.29, cfg.headY, cfg.noseZ);
    group.add(hl);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 2.4, 12, 1, true), coneMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(side * cfg.width * 0.29, cfg.headY, cfg.noseZ - 1.2);
    group.add(cone);
    const spot = new THREE.SpotLight(0xbffcff, 42, 55, 0.45, 0.55, 1.6);
    spot.position.set(side * cfg.width * 0.29, cfg.headY + 0.09, cfg.noseZ + 0.08);
    spot.target.position.set(side * cfg.width * 0.29, 0.2, -12);
    group.add(spot);
    group.add(spot.target);
  }

  // ---------- Heckleuchten (bremsabhaengig) ----------
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x300008, emissive: 0xff2244, emissiveIntensity: 2.4 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(cfg.width * 0.8, 0.11, 0.08), tailMat);
  tail.position.set(0, cfg.tailY, cfg.tailZ);
  group.add(tail);
  parts.tailMat = tailMat;

  // ---------- Heckfluegel ----------
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x1a1533, metalness: 0.85, roughness: 0.25 });
  const wing = new THREE.Mesh(new THREE.BoxGeometry(cfg.width * 0.96, 0.06, 0.42), wingMat);
  wing.position.set(cfg.wingPos[0], cfg.wingPos[1], cfg.wingPos[2]);
  group.add(wing);
  parts.wing = wing;
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x2a2450, metalness: 0.75, roughness: 0.35 });
  for (const side of [-0.6, 0.6]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), strutMat);
    strut.position.set(side * cfg.width * 0.32, cfg.strutY, cfg.wingPos[2]);
    group.add(strut);
  }

  // ---------- Spiegel ----------
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x0d0d1a, metalness: 0.7, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.22), mirrorMat);
    arm.position.set(side * cfg.width * 0.45, cfg.mirrorY, -0.5);
    group.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.08), mirrorMat);
    mirror.position.set(side * cfg.width * 0.51, cfg.mirrorY, -0.62);
    group.add(mirror);
  }

  // ---------- Antenne ----------
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 0.6, 6),
    new THREE.MeshStandardMaterial({ color: 0x222233, metalness: 0.85, roughness: 0.4 })
  );
  antenna.position.set(0, cfg.antennaY, 0.35);
  group.add(antenna);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2ec4 }));
  tip.position.set(0, cfg.antennaY + 0.32, 0.35);
  group.add(tip);

  // ---------- Unterboden-Glow ----------
  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(cfg.width * 0.9, 0.07, cfg.length * 0.86),
    new THREE.MeshStandardMaterial({ color: 0x00222a, emissive: 0x00f0ff, emissiveIntensity: 2.4 })
  );
  glow.position.y = 0.14;
  group.add(glow);
  const underlight = new THREE.PointLight(0x00f0ff, 10, 14, 1.8);
  underlight.position.set(0, 0.3, 0);
  group.add(underlight);
  parts.underlight = underlight;

  // ---------- Raeder: Reifen, Felge, Speichen, Neon-Ring, Bremsscheibe ----------
  const tireGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.26, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x07070c, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xb0b8c8, metalness: 0.95, roughness: 0.18, emissive: 0x00f0ff, emissiveIntensity: 0.9
  });
  parts.rimMat = rimMat;
  const discGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.05, 20);
  discGeo.rotateZ(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.25, 0.04, 10, 24);
  ringGeo.rotateY(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.04, 0.44, 0.05);
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.6, roughness: 0.5 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd42a2a, metalness: 0.4, roughness: 0.4 });
  const caliperGeo = new THREE.BoxGeometry(0.06, 0.16, 0.2);

  const wx = cfg.trackHalf;
  const wz = cfg.wheelZ;
  const wheelPositions = [[-wx, cfg.wheelY, -wz], [wx, cfg.wheelY, -wz], [-wx, cfg.wheelY, wz], [wx, cfg.wheelY, wz]];
  for (let i = 0; i < wheelPositions.length; i++) {
    const [x, y, z] = wheelPositions[i];
    const wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(tireGeo, tireMat));
    wheel.add(new THREE.Mesh(discGeo, rimMat));
    wheel.add(new THREE.Mesh(ringGeo, rimMat));
    for (let k = 0; k < 5; k++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (k / 5) * Math.PI;
      wheel.add(spoke);
    }
    // Bremsscheibe und Sattel (sichtbar durch die Speichen)
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), brakeMat);
    brake.rotation.z = Math.PI / 2;
    wheel.add(brake);
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(0, 0.1, -0.12);
    wheel.add(caliper);
    wheel.position.set(x, y, z);
    group.add(wheel);
    wheels.push(wheel);
  }

  // ---------- Energie-Schild ----------
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff, transparent: true, opacity: 0, wireframe: true, depthWrite: false
    })
  );
  shieldMesh.position.y = 0.9;
  shieldMesh.visible = false;
  group.add(shieldMesh);
  parts.shieldMesh = shieldMesh;

  return { group, wheels, parts, cfg, bodyMat, glassMat };
}
