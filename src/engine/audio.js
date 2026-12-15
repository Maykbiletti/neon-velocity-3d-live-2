export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.motor = null;
    this.boost = null;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.ctx.destination);

    // Drehzahlabhaengiger Motor (Saegezahn + Sub-Oszillator durch Tiefpass)
    this.motor = { osc: null, sub: null, filter: null, gain: null };
    const m = this.motor;
    m.gain = this.ctx.createGain();
    m.gain.gain.value = 0;
    m.filter = this.ctx.createBiquadFilter();
    m.filter.type = 'lowpass';
    m.filter.frequency.value = 500;
    m.filter.Q.value = 4;
    m.osc = this.ctx.createOscillator();
    m.osc.type = 'sawtooth';
    m.osc.frequency.value = 50;
    m.sub = this.ctx.createOscillator();
    m.sub.type = 'square';
    m.sub.frequency.value = 25;
    m.osc.connect(m.filter);
    m.sub.connect(m.filter);
    m.filter.connect(m.gain);
    m.gain.connect(this.master);
    m.osc.start();
    m.sub.start();

    // Boost-Whoosh (geloopter Rausch-Puffer durch Bandpass)
    this.noiseBuffer = this.makeNoise(2);
    this.boost = { src: null, filter: null, gain: null };
    const b = this.boost;
    b.src = this.ctx.createBufferSource();
    b.src.buffer = this.noiseBuffer;
    b.src.loop = true;
    b.filter = this.ctx.createBiquadFilter();
    b.filter.type = 'bandpass';
    b.filter.frequency.value = 900;
    b.filter.Q.value = 0.6;
    b.gain = this.ctx.createGain();
    b.gain.gain.value = 0;
    b.src.connect(b.filter);
    b.filter.connect(b.gain);
    b.gain.connect(this.master);
    b.src.start();
  }

  makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  updateMotor(speedRatio, boosting) {
    if (!this.ctx) return;
    const m = this.motor;
    const base = 45 + speedRatio * 140 + (boosting ? 40 : 0);
    const t = this.ctx.currentTime;
    m.osc.frequency.setTargetAtTime(base, t, 0.05);
    m.sub.frequency.setTargetAtTime(base / 2, t, 0.05);
    m.filter.frequency.setTargetAtTime(400 + speedRatio * 1400, t, 0.05);
    const vol = 0.05 + speedRatio * 0.1 + (boosting ? 0.04 : 0);
    m.gain.gain.setTargetAtTime(vol, t, 0.08);
    this.setBoost(boosting);
  }

  setBoost(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.boost.gain.gain.setTargetAtTime(on ? 0.16 : 0, t, on ? 0.08 : 0.2);
    this.boost.filter.frequency.setTargetAtTime(on ? 1800 : 900, t, 0.1);
  }

  motorOff() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.motor.gain.gain.setTargetAtTime(0, t, 0.1);
    this.setBoost(false);
  }

  collision() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(3000, t);
    filt.frequency.exponentialRampToValueAtTime(200, t + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.32);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.4, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(og);
    og.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  pickup() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const start = t + i * 0.09;
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.18, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  }

  nearMiss() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(1400, t + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  zone() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(330, t + 0.5);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.75);
  }

  powerup() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const start = t + i * 0.07;
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.14, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  shieldBreak() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  slick() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(600, t);
    filt.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.4);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
    return this.muted;
  }
}
