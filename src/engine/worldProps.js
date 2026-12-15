// Sonderbauwerke entlang der Strecke: Tunnel, Bruecke, Wasser und Fussgaenger.
// Aufgeteilt aus world.js, damit jedes Modul ueberschaubar bleibt.
//
// Alle Funktionen arbeiten auf dem World-Objekt (this) und nutzen dessen
// Zwischenspeicher (point, point2, point3) sowie this.dummy.

import * as THREE from 'three';
import { roadToWorld, ROAD_HALF, SIDEWALK_INNER, SIDEWALK_OUTER, inTunnel, onBridge, sampleRoad } from './road.js';
import { makeWaterTexture } from './roadTextures.js';

export const PED_COUNT = 28;

// ---------------- Tunnel ----------------
export function buildTunnel(world) {
  const len = 26;
  world.tunnelMat = new THREE.MeshStandardMaterial({ color: 0x5c6270, roughness: 0.8, metalness: 0.1, side: THREE.BackSide });
  world.tunnelMat2 = new THREE.MeshStandardMaterial({ color: 0x3e434e, roughness: 0.85, metalness: 0.1 });
  world.tunnelLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff2cc, emissive: 0xffe4a8, emissiveIntensity: 3.0
  });
  const n = 16;
  // Tunnelroehre: Boegen alle 6 m (nur sichtbar, wenn in einem Tunnelabschnitt)
  const archGeo = new THREE.TorusGeometry(ROAD_HALF + 1.6, 0.55, 6, 14, Math.PI);
  world.tunnelArches = new THREE.InstancedMesh(archGeo, world.tunnelMat2, n * 4);
  world.tunnelArches.frustumCulled = false;
  world.scene.add(world.tunnelArches);
  const wallGeo = new THREE.BoxGeometry(0.6, 6.4, len);
  world.tunnelWalls = new THREE.InstancedMesh(wallGeo, world.tunnelMat2, 2);
  world.tunnelWalls.frustumCulled = false;
  world.scene.add(world.tunnelWalls);
  const ceilGeo = new THREE.BoxGeometry(ROAD_HALF * 2 + 4, 0.4, len);
  world.tunnelCeil = new THREE.InstancedMesh(ceilGeo, world.tunnelMat2, 1);
  world.tunnelCeil.frustumCulled = false;
  world.scene.add(world.tunnelCeil);
  const lightGeo = new THREE.BoxGeometry(1.6, 0.12, 0.5);
  world.tunnelLights = new THREE.InstancedMesh(lightGeo, world.tunnelLightMat, n * 4);
  world.tunnelLights.frustumCulled = false;
  world.scene.add(world.tunnelLights);
}

// ---------------- Bruecke ----------------
export function buildBridge(world) {
  world.bridgeMat = new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.85, metalness: 0.05 });
  world.bridgeRailMat = new THREE.MeshStandardMaterial({ color: 0xb9c0cc, roughness: 0.4, metalness: 0.7 });
  const n = 14;
  world.bridgeBeams = new THREE.InstancedMesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 5, 0.9, 26), world.bridgeMat, n);
  world.bridgePillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 12, 1.2), world.bridgeMat, n * 2);
  world.bridgeRails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 1.1, 26), world.bridgeRailMat, n * 2);
  for (const m of [world.bridgeBeams, world.bridgePillars, world.bridgeRails]) {
    m.frustumCulled = false;
    world.scene.add(m);
  }
}

// ---------------- Wasser unter den Bruecken ----------------
export function buildWater(world) {
  world.waterTex = makeWaterTexture();
  world.waterTex.repeat.set(6, 6);
  world.waterMat = new THREE.MeshStandardMaterial({
    map: world.waterTex, color: 0x1b3a55, roughness: 0.18, metalness: 0.6,
    transparent: true, opacity: 0.9
  });
  const geo = new THREE.PlaneGeometry(420, 420);
  geo.rotateX(-Math.PI / 2);
  world.water = new THREE.Mesh(geo, world.waterMat);
  world.water.frustumCulled = false;
  world.scene.add(world.water);
}

// ---------------- Fussgaenger ----------------
export function buildPedestrians(world) {
  const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.7, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.17, 8, 6);
  world.pedBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  world.pedHeadMat = new THREE.MeshStandardMaterial({ color: 0xd8b08a, roughness: 0.8 });
  world.pedBodies = new THREE.InstancedMesh(bodyGeo, world.pedBodyMat, PED_COUNT);
  world.pedHeads = new THREE.InstancedMesh(headGeo, world.pedHeadMat, PED_COUNT);
  world.pedBodies.frustumCulled = false;
  world.pedHeads.frustumCulled = false;
  world.scene.add(world.pedBodies);
  world.scene.add(world.pedHeads);
  const cols = [0x3a6ea5, 0xb83a4a, 0x3a7d44, 0x8a6db8, 0xc98a2e, 0x555577, 0x2e8a8a, 0xa53a6e];
  const col = new THREE.Color();
  for (let i = 0; i < PED_COUNT; i++) {
    col.setHex(cols[i % cols.length]);
    world.pedBodies.setColorAt(i, col);
  }
  world.pedBodies.instanceColor.needsUpdate = true;
  world.peds = [];
  for (let i = 0; i < PED_COUNT; i++) {
    world.peds.push({
      s: Math.random() * world.windowLength(),
      side: i % 2 === 0 ? -1 : 1,
      lat: SIDEWALK_INNER + 0.8 + Math.random() * (SIDEWALK_OUTER - SIDEWALK_INNER - 1.6),
      speed: (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 1.2),
      phase: Math.random() * 6.28
    });
  }
}

// ---------------- Laufende Aktualisierung ----------------
export function updateTunnel(world, carS) {
  const n = world.tunnelArches.count;
  const inside = inTunnel(carS);
  world.tunnelVisible = inside;
  const show = inside ? 1 : 0.001;
  const d = world.dummy;
  const startS = Math.floor((carS - 30) / 6) * 6;
  for (let i = 0; i < n; i++) {
    const s = startS + i * 6;
    const p = roadToWorld(s, 0, 0, world.point || (world.point = {}));
    const vis = inTunnel(s) ? show : 0.001;
    d.position.set(p.x, p.y + 1.2, p.z);
    d.rotation.set(0, p.h, 0);
    d.scale.set(vis, vis, vis);
    d.updateMatrix();
    world.tunnelArches.setMatrixAt(i, d.matrix);
    d.position.set(p.x, p.y + 6.0, p.z);
    d.updateMatrix();
    world.tunnelLights.setMatrixAt(i, d.matrix);
  }
  world.tunnelArches.instanceMatrix.needsUpdate = true;
  world.tunnelLights.instanceMatrix.needsUpdate = true;

  const r = sampleRoad(carS + 10, sampleScratch);
  for (let side = 0; side < 2; side++) {
    const lat = (side === 0 ? -1 : 1) * (ROAD_HALF + 1.8);
    const w = roadToWorld(carS + 10, lat, 0, world.point2 || (world.point2 = {}));
    d.position.set(w.x, w.y + 3.2, w.z);
    d.rotation.set(0, w.h, 0);
    d.scale.set(show, show, show);
    d.updateMatrix();
    world.tunnelWalls.setMatrixAt(side, d.matrix);
  }
  world.tunnelWalls.instanceMatrix.needsUpdate = true;
  d.position.set(r.x, r.y + 6.6, r.z);
  d.rotation.set(0, r.h, 0);
  d.scale.set(show, show, show);
  d.updateMatrix();
  world.tunnelCeil.setMatrixAt(0, d.matrix);
  world.tunnelCeil.instanceMatrix.needsUpdate = true;
}

export function updateBridge(world, carS) {
  const d = world.dummy;
  const inside = onBridge(carS);
  const show = inside ? 1 : 0.001;
  const startS = Math.floor((carS - 20) / 26) * 26;
  for (let i = 0; i < world.bridgeBeams.count; i++) {
    const s = startS + i * 26;
    const vis = onBridge(s) ? show : 0.001;
    const p = roadToWorld(s, 0, 0, world.point || (world.point = {}));
    d.position.set(p.x, p.y - 0.7, p.z);
    d.rotation.set(0, p.h, 0);
    d.scale.set(vis, vis, vis);
    d.updateMatrix();
    world.bridgeBeams.setMatrixAt(i, d.matrix);
    for (let j = 0; j < 2; j++) {
      const side = j === 0 ? -1 : 1;
      const lat = side * (ROAD_HALF + 1.5);
      const pp = roadToWorld(s, lat, 0, world.point2 || (world.point2 = {}));
      d.position.set(pp.x, pp.y - 7, pp.z);
      d.rotation.set(0, pp.h, 0);
      d.scale.set(vis, vis, vis);
      d.updateMatrix();
      world.bridgePillars.setMatrixAt(i * 2 + j, d.matrix);
      d.position.set(pp.x, pp.y + 0.6, pp.z);
      d.updateMatrix();
      world.bridgeRails.setMatrixAt(i * 2 + j, d.matrix);
    }
  }
  world.bridgeBeams.instanceMatrix.needsUpdate = true;
  world.bridgePillars.instanceMatrix.needsUpdate = true;
  world.bridgeRails.instanceMatrix.needsUpdate = true;
}

export function updateWater(world, carS) {
  const p = roadToWorld(carS + 40, 0, 0, world.point3 || (world.point3 = {}));
  world.water.position.set(p.x, p.y - 11, p.z);
}

export function updatePedestrians(world, delta, carS, now) {
  const d = world.dummy;
  const minS = carS - 30;
  const maxS = carS + world.windowLength() - 40;
  for (let i = 0; i < world.peds.length; i++) {
    const pd = world.peds[i];
    pd.s += pd.speed * delta;
    if (pd.s < minS - 20) pd.s = maxS;
    if (pd.s > maxS + 20) pd.s = minS;
    const lat = pd.side * pd.lat;
    const p = roadToWorld(pd.s, lat, 0, world.point || (world.point = {}));
    const bob = Math.abs(Math.sin(now * 0.004 * Math.abs(pd.speed) + pd.phase)) * 0.09;
    d.position.set(p.x, p.y + 0.62 + bob, p.z);
    d.rotation.set(0, p.h, 0);
    d.scale.set(1, 1, 1);
    d.updateMatrix();
    world.pedBodies.setMatrixAt(i, d.matrix);
    d.position.set(p.x, p.y + 1.34 + bob, p.z);
    d.updateMatrix();
    world.pedHeads.setMatrixAt(i, d.matrix);
  }
  world.pedBodies.instanceMatrix.needsUpdate = true;
  world.pedHeads.instanceMatrix.needsUpdate = true;
}

const sampleScratch = { x: 0, y: 0, z: 0, h: 0, kappa: 0, slope: 0, banking: 0, s: 0 };
