// Geschwindigkeitslinien als 2D-Overlay. Dezenter als frueher: nur bei hohem
// Tempo und Boost sichtbar, nie im Menue oder bei Pause.

export class SpeedLines {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.lines = [];
    this.resize();
    window.addEventListener('resize', () => this.resize());
    for (let i = 0; i < 44; i++) this.lines.push(this.newLine());
  }

  resize() {
    this.w = this.canvas.width = window.innerWidth;
    this.h = this.canvas.height = window.innerHeight;
  }

  newLine() {
    // Radial vom Bildmittelpunkt nach aussen
    return {
      angle: Math.random() * Math.PI * 2,
      radius: 0.25 + Math.random() * 0.45,
      speed: 0.6 + Math.random() * 1.1,
      alpha: 0.1 + Math.random() * 0.25,
      len: 0.05 + Math.random() * 0.1
    };
  }

  update(delta, intensity) {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.w, this.h);
    if (intensity <= 0.05) {
      this.canvas.style.opacity = '0';
      return;
    }
    this.canvas.style.opacity = String(Math.min(0.85, intensity));
    const cx = this.w / 2;
    const cy = this.h * 0.46;
    const maxR = Math.hypot(this.w, this.h) * 0.62;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (const l of this.lines) {
      l.radius += l.speed * delta * (0.8 + intensity);
      if (l.radius > 1.1) {
        l.radius = 0.18 + Math.random() * 0.12;
        l.angle = Math.random() * Math.PI * 2;
      }
      const r0 = l.radius * maxR;
      const r1 = Math.min(maxR * 1.2, r0 + l.len * maxR * (0.5 + intensity));
      ctx.strokeStyle = 'rgba(180, 235, 255,' + (l.alpha * intensity).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(l.angle) * r0, cy + Math.sin(l.angle) * r0);
      ctx.lineTo(cx + Math.cos(l.angle) * r1, cy + Math.sin(l.angle) * r1);
      ctx.stroke();
    }
  }
}
