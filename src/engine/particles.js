import * as THREE from 'three';

// Partikelsysteme: Abgas (Boost), Reifenrauch beim Driften, Wassergischt bei
// Regen und Regen selbst. Alle Systeme sind Points mit einem gemeinsamen
// Puffer (kein Neuanlegen pro Partikel).

export class ExhaustParticles {
  constructor(scene, count = 220) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    this.lifes = new Float32Array(count);
    // Kurzlebig: Abgas soll am Heck verpuffen, nicht durch die Kamera fliegen.
    // (Vorher 0.7 s Lebensdauer und Autotempo in +z -> Riesenquadrate im Bild.)
    this.maxLife = 0.32;
    this.cursor = 0;

    for (let i = 0; i < count; i++) this.positions[i * 3 + 1] = -100;
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.material = new THREE.PointsMaterial({
      size: 0.3, vertexColors: true, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.colA = new THREE.Color(0xff5a2a);
    this.colB = new THREE.Color(0x00f0ff);
  }

  emit(x, y, z, col, vx, vy, vz) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.lifes[i] = this.maxLife;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    const j = 0.75 + Math.random() * 0.5;
    this.colors[i * 3] = Math.min(1, col.r * j);
    this.colors[i * 3 + 1] = Math.min(1, col.g * j);
    this.colors[i * 3 + 2] = Math.min(1, col.b * j);
    this.velocities[i * 3] = vx;
    this.velocities[i * 3 + 1] = vy;
    this.velocities[i * 3 + 2] = vz;
  }

  update(delta, car) {
    const boosting = car.boosting;
    const count = Math.max(1, Math.round((boosting ? 130 : 34) * delta));
    const rear = car.rearPosition();
    // Ausstoss relativ zum Auto, nicht mit Autotempo: sonst fliegen die
    // Partikel in die Kamera. Eine Grunddrift nach hinten bleibt.
    const g = car.group;
    const back = g ? { x: Math.sin(g.rotation.y), z: Math.cos(g.rotation.y) } : { x: 0, z: 1 };
    for (let k = 0; k < count; k++) {
      const drift = boosting ? 10 : 4;
      this.emit(
        rear.x + (Math.random() - 0.5) * 0.5,
        rear.y + (Math.random() - 0.5) * 0.12,
        rear.z,
        boosting ? this.colB : this.colA,
        back.x * drift + (Math.random() - 0.5) * 1.4,
        0.4 + Math.random() * 0.9,
        back.z * drift + (Math.random() - 0.5) * 1.4
      );
    }
    for (let i = 0; i < this.count; i++) {
      if (this.lifes[i] <= 0) continue;
      this.lifes[i] -= delta;
      this.positions[i * 3] += this.velocities[i * 3] * delta;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * delta;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * delta;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

// Reifenrauch (Driften) und Wassergischt (Regen) in einem System
export class SmokeParticles {
  constructor(scene, count = 360) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    this.lifes = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.sizes = new Float32Array(count);
    this.cursor = 0;
    for (let i = 0; i < count; i++) this.positions[i * 3 + 1] = -100;
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.material = new THREE.PointsMaterial({
      size: 0.62, vertexColors: true, transparent: true, opacity: 0.42,
      depthWrite: false, sizeAttenuation: true, blending: THREE.NormalBlending
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.smokeCol = new THREE.Color(0xdedede);
    this.sprayCol = new THREE.Color(0xb9d6ee);
  }

  emit(x, y, z, col, vx, vy, vz, life) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.lifes[i] = life;
    this.maxLife[i] = life;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    const j = 0.8 + Math.random() * 0.3;
    this.colors[i * 3] = col.r * j;
    this.colors[i * 3 + 1] = col.g * j;
    this.colors[i * 3 + 2] = col.b * j;
    this.velocities[i * 3] = vx;
    this.velocities[i * 3 + 1] = vy;
    this.velocities[i * 3 + 2] = vz;
  }

  update(delta, car, wet, drifting) {
    const slip = car.physics ? Math.abs(car.physics.slipAngleRear) : 0;
    const spin = car.wheelSpin || 0;
    // Rauch beim Driften / bei durchdrehenden Raedern
    const smokeRate = drifting ? 160 * Math.min(1, slip * 2.2 + 0.4) : spin > 0.4 ? 60 : 0;
    if (smokeRate > 0) {
      const n = Math.max(1, Math.round(smokeRate * delta));
      const pts = car.rearWheelPositions();
      for (let k = 0; k < n; k++) {
        const p = pts[k % 2];
        this.emit(
          p.x + (Math.random() - 0.5) * 0.4, p.y, p.z + (Math.random() - 0.5) * 0.4,
          this.smokeCol,
          (Math.random() - 0.5) * 2.5, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 2,
          0.7 + Math.random() * 0.6
        );
      }
    }
    // Wassergischt bei Regen und Tempo
    const sprayRate = wet > 0.35 && car.speed > 12 ? Math.round(wet * car.speed * 1.1 * delta) : 0;
    if (sprayRate > 0) {
      const pts = car.rearWheelPositions();
      for (let k = 0; k < sprayRate; k++) {
        const p = pts[k % 2];
        this.emit(
          p.x + (Math.random() - 0.5) * 0.5, p.y, p.z + (Math.random() - 0.5) * 0.6,
          this.sprayCol,
          (Math.random() - 0.5) * 3.5, 0.4 + Math.random() * 1.2, car.speed * 0.2 + (Math.random() - 0.5) * 3,
          0.35 + Math.random() * 0.3
        );
      }
    }
    for (let i = 0; i < this.count; i++) {
      if (this.lifes[i] <= 0) continue;
      this.lifes[i] -= delta;
      if (this.lifes[i] <= 0) {
        this.positions[i * 3 + 1] = -100;
        continue;
      }
      this.positions[i * 3] += this.velocities[i * 3] * delta;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * delta;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * delta;
      // ausblenden ueber Farbe
      const fade = this.lifes[i] / this.maxLife[i];
      this.colors[i * 3] *= 0.985 + fade * 0.015;
      this.colors[i * 3 + 1] *= 0.985 + fade * 0.015;
      this.colors[i * 3 + 2] *= 0.985 + fade * 0.015;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}

// Regen: fallende Linien im Kamerabereich, seitlich versetzt
export class Rain {
  constructor(scene, count = 900) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.speeds = new Float32Array(count);
    this.len = 0.9;
    for (let i = 0; i < count; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * 70;
      this.positions[i * 3 + 1] = Math.random() * 30;
      this.positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.speeds[i] = 28 + Math.random() * 22;
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = new THREE.PointsMaterial({
      color: 0xa8c8e8, size: 0.22, transparent: true, opacity: 0.5,
      depthWrite: false, sizeAttenuation: true
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(delta, wet, carPos, carSpeed) {
    const active = wet > 0.25;
    this.points.visible = active;
    if (!active) return;
    this.material.opacity = Math.min(0.65, wet * 0.75);
    const fall = delta * 1.0;
    for (let i = 0; i < this.count; i++) {
      this.positions[i * 3 + 1] -= this.speeds[i] * fall;
      // Regen kommt leicht schraeg (Fahrtwind)
      this.positions[i * 3 + 2] += carSpeed * 0.35 * delta;
      if (this.positions[i * 3 + 1] < 0) {
        this.positions[i * 3 + 1] = 28 + Math.random() * 6;
        this.positions[i * 3] = (Math.random() - 0.5) * 70;
        this.positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      if (this.positions[i * 3 + 2] > 45) this.positions[i * 3 + 2] -= 90;
    }
    this.points.position.set(carPos.x, carPos.y, carPos.z);
    this.geometry.attributes.position.needsUpdate = true;
  }
}
