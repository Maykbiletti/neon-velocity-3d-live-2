// Fahrzeugvorschau im Menue: nutzt DENSELBEN WebGL-Kontext wie das Spiel.
// Ein zweiter Renderer wuerde auf schwachen Geraeten den ersten Kontext
// verdraengen – der Hauptcanvas blieb dann schwarz (gemessen: A/B-Test).
//
// Ablauf: eine kleine eigene Szene mit dem Fahrzeug wird in ein Render-Target
// gezeichnet und die Pixel einmalig per readPixels in einen 2D-Canvas kopiert.
// Das passiert nur bei Modell-/Lackwechsel (nicht pro Bild), also praktisch
// kostenlos. Gezogen dreht die Vorschau ueber die Bildmatrix.

import * as THREE from 'three';
import { buildCarModel, MODELS } from '../engine/carModel.js';
import { PAINTS } from '../engine/vehicleSpecs.js';

export class GaragePreview {
  constructor(container) {
    this.container = container;
    this.angle = 0.6;
    this.spin = true;
    this.dragging = false;
    this.lastX = 0;
    this.ok = false;
    this.modelId = null;
    this.paintId = null;
    this.generation = 0;
    if (!container) return;

    // 2D-Canvas als sichtbare Flaeche
    const canvas = document.createElement('canvas');
    canvas.className = 'garage-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.insertBefore(canvas, container.firstChild);
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.width = 360;
    this.height = 200;
    canvas.width = this.width;
    canvas.height = this.height;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, this.width / this.height, 0.1, 60);
    this.camera.position.set(3.4, 1.5, 4.2);
    this.camera.lookAt(0, 0.5, 0);

    const hemi = new THREE.HemisphereLight(0xa8d4ff, 0x2a2438, 1.9);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xe8f6ff, 4.2);
    key.position.set(4, 7, 5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xff2ec4, 1.6);
    rim.position.set(-5, 4.5, -4);
    this.scene.add(rim);
    const fill = new THREE.PointLight(0x00f0ff, 14, 16, 2);
    fill.position.set(0, 2.6, 3.6);
    this.scene.add(fill);
    this.scene.add(new THREE.AmbientLight(0x6a78a0, 0.9));

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this.bindDrag(container);
    if (typeof ResizeObserver !== 'undefined') {
      // Vorschau immer im Seitenverhaeltnis des Kastens halten: sonst wird das
      // Fahrzeug auf schmalen Geraeten auseinandergezogen (gemessen 390x844).
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    }
    this.resize();
    this.ok = true;
  }

  // Vorschau-Aufloesung an die Groesse des Kastens anpassen
  resize() {
    if (!this.ok || !this.container) return;
    const w = Math.max(60, this.container.clientWidth);
    const h = Math.max(60, this.container.clientHeight);
    const aspect = w / h;
    const W = 360;
    const H = Math.max(80, Math.round(W / aspect));
    if (W === this.width && H === this.height) return;
    this.width = W;
    this.height = H;
    this.canvas.width = W;
    this.canvas.height = H;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.target) this.target.setSize(W, H);
    this.pixels = new Uint8Array(W * H * 4);
    this.generation++;
  }

  // Der Hauptrenderer wird nachtraeglich gesetzt (er existiert vor der Vorschau)
  attachRenderer(renderer, scene3d) {
    if (!this.ok || this.renderer) return;
    this.renderer = renderer;
    // Lack braucht Umgebungsreflexion: ohne sie wirkt das Fahrzeug in der
    // Vorschau matt und dunkel (gemessen im Vergleich zum Fahrbild).
    if (scene3d) {
      this.scene.environment = scene3d.envNight || null;
      this.scene.environmentIntensity = 0.9;
    }
    this.target = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, alpha: true, premultipliedAlpha: false
    });
    this.pixels = new Uint8Array(this.width * this.height * 4);
    this.last = performance.now();
    this.tick();
  }

  bindDrag(el) {
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.spin = false;
      this.lastX = e.clientX;
      if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.angle += (e.clientX - this.lastX) * 0.012;
      this.lastX = e.clientX;
    });
    const end = () => {
      this.dragging = false;
      this.idleSince = performance.now();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
  }

  setModel(modelId, paintId) {
    if (!this.ok) return;
    const id = MODELS[modelId] ? modelId : 'phantom';
    if (this.modelId === id && this.paintId === paintId) return;
    this.modelId = id;
    this.paintId = paintId;
    const paint = PAINTS[paintId] ? PAINTS[paintId].color : PAINTS.blue.color;
    while (this.pivot.children.length > 0) this.disposeModel(this.pivot.children[0]);
    this.model = buildCarModel(id, paint);
    this.pivot.add(this.model.group);
    this.generation++;
  }

  setPaint(paintId) {
    if (!this.ok || !this.model || !PAINTS[paintId]) return;
    if (this.paintId === paintId) return;
    this.paintId = paintId;
    this.model.bodyMat.color.setHex(PAINTS[paintId].color);
    this.generation++;
  }

  disposeModel(obj) {
    this.pivot.remove(obj);
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }

  // Ein Bild der Vorschau in den 2D-Canvas kopieren (nur bei Aenderung/Drehung)
  render() {
    if (!this.ok || !this.renderer || !this.target) return;
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevAutoClear = r.autoClear;
    const prevClearColor = r.getClearColor(new THREE.Color());
    const prevClearAlpha = r.getClearAlpha();
    const prevXR = r.xr.enabled;
    r.xr.enabled = false;
    r.autoClear = true;
    r.setRenderTarget(this.target);
    // Transparent ausraeumen, damit der CSS-Hintergrund des Kastens durchscheint
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    this.pivot.rotation.y = this.angle;
    r.render(this.scene, this.camera);
    r.readRenderTargetPixels(this.target, 0, 0, this.width, this.height, this.pixels);
    r.setRenderTarget(prevTarget);
    r.autoClear = prevAutoClear;
    r.setClearColor(prevClearColor, prevClearAlpha);
    r.xr.enabled = prevXR;

    // readPixels liefert von unten nach oben -> Zeilen beim Kopieren spiegeln
    const img = this.ctx.createImageData(this.width, this.height);
    const rowBytes = this.width * 4;
    for (let y = 0; y < this.height; y++) {
      const src = (this.height - 1 - y) * rowBytes;
      img.data.set(this.pixels.subarray(src, src + rowBytes), y * rowBytes);
    }
    this.ctx.putImageData(img, 0, 0);
  }

  tick = () => {
    if (!this.ok || !this.renderer) return;
    requestAnimationFrame(this.tick);
    if (this.container.offsetParent === null) return;   // Menue nicht sichtbar
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;

    let changed = false;
    if (!this.dragging) {
      if (!this.spin && this.idleSince && now - this.idleSince > 2500) this.spin = true;
      if (this.spin) { this.angle += dt * 0.5; changed = true; }
    } else {
      changed = true;
    }
    if (changed || this.generation !== this.lastGeneration) {
      this.lastGeneration = this.generation;
      this.render();
    }
  };
}
