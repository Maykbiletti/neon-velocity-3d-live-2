// Automatische Grafikqualitaet.
//
// Vier Stufen (3 = hoch, 0 = sparsam). Die Stufe wird anhand der Geraete-
// leistung (Renderer-Kennung, Bildschirmgroesse, Arbeitsspeicher-Hinweis)
// vorbelegt und waehrend des Spiels anhand der echten Bildrate nachgeregelt.
//
// Jede Stufe legt fest: Pixelverhaeltnis, Schatten, Bloom, MSAA, Regen,
// Partikel und Sichtweite. Die Szene fragt diese Werte ab.

const STAGES = [
  { level: 0, pixelRatio: 0.7, shadows: false, shadowMapSize: 512, bloom: false, msaa: 0, rain: false, particles: false, name: 'Sparsam' },
  { level: 1, pixelRatio: 0.85, shadows: false, shadowMapSize: 512, bloom: true, msaa: 0, rain: true, particles: true, name: 'Niedrig' },
  { level: 2, pixelRatio: 1.0, shadows: true, shadowMapSize: 1024, bloom: true, msaa: 0, rain: true, particles: true, name: 'Mittel' },
  { level: 3, pixelRatio: 1.0, shadows: true, shadowMapSize: 2048, bloom: true, msaa: 4, rain: true, particles: true, name: 'Hoch' }
];

export class QualityManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.stages = STAGES;
    this.index = 3;
    this.samples = [];
    this.lastFps = 60;
    this.auto = true;
    this.detect();
  }

  get stage() { return STAGES[this.index]; }
  get pixelRatio() { return Math.min(window.devicePixelRatio || 1, this.stage.pixelRatio); }
  get shadows() { return this.stage.shadows; }
  get shadowMapSize() { return this.stage.shadowMapSize; }
  get bloom() { return this.stage.bloom; }
  get msaa() { return this.stage.msaa; }
  get rain() { return this.stage.rain; }
  get particles() { return this.stage.particles; }
  get name() { return this.stage.name; }

  // Voreinstellung aus Geraetemerkmalen
  detect() {
    let level = 3;
    const dpr = window.devicePixelRatio || 1;
    const pixels = window.innerWidth * window.innerHeight * dpr * dpr;
    const mem = navigator.deviceMemory || navigator.hardwareConcurrency || 4;
    const ua = navigator.userAgent || '';
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || Math.min(window.innerWidth, window.innerHeight) < 500;
    const gl = this.renderer.getContext();
    let gpu = '';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    } catch (e) { gpu = ''; }
    const weakGpu = /Adreno [3-6]|Mali-[4T]|PowerVR|Intel HD Graphics [2-5]/i.test(gpu);

    if (mobile) level = weakGpu || pixels > 2.5e6 ? 1 : 2;
    if (weakGpu && !mobile) level = 2;
    if (pixels > 8e6) level = Math.min(level, 2);
    if ((navigator.hardwareConcurrency || 8) <= 2 && !mobile) level = Math.min(level, 1);
    this.index = Math.max(0, Math.min(3, level));
    this.gpu = gpu;
    this.isMobile = mobile;
  }

  apply() {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = this.shadows;
  }

  // Bildrate mitteln (gleitendes Fenster)
  sample(delta) {
    this.samples.push(1 / Math.max(delta, 0.0001));
    if (this.samples.length > 60) this.samples.shift();
    if (this.samples.length >= 20) {
      let s = 0;
      for (const v of this.samples) s += v;
      this.lastFps = s / this.samples.length;
    }
    return this.lastFps;
  }

  // Eine Stufe herunter (gibt true zurueck, wenn sich etwas geaendert hat)
  downgrade() {
    if (!this.auto || this.index <= 0) return false;
    this.index--;
    this.samples = [];
    return true;
  }

  // Manuell eine Stufe hoeher (Menue)
  upgrade() {
    if (this.index >= 3) return false;
    this.index++;
    this.samples = [];
    return true;
  }

  setLevel(level) {
    this.index = Math.max(0, Math.min(3, level | 0));
    this.samples = [];
  }
}

export { STAGES as QUALITY_STAGES };
