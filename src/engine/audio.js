export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.motor = null;
    this.boost = null;
    this.noiseBuffer = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.musicVolume = 0.5;
    this.music = { playing: false, timer: null, step: 0, nextTime: 0 };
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

    // Drehzahlabhängiger Motor (Sägezahn + Sub-Oszillator durch Tiefpass)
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

  // ---------- Musik ----------

  initMusic() {
    if (this.musicGain) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.master);
    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 5200;
    this.musicFilter.Q.value = 0.7;
    this.musicFilter.connect(this.musicGain);
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.05);
    }
  }

  startMusic() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.initMusic();
    if (this.music.playing) return;
    this.music.playing = true;
    this.music.nextTime = this.ctx.currentTime + 0.08;
    this.music.timer = setInterval(() => this.scheduleMusic(), 30);
    this.scheduleMusic();
  }

  stopMusic() {
    this.music.playing = false;
    if (this.music.timer) {
      clearInterval(this.music.timer);
      this.music.timer = null;
    }
  }

  scheduleMusic() {
    if (!this.ctx || !this.music.playing) return;
    const horizon = this.ctx.currentTime + 0.25;
    let guard = 0;
    while (this.music.nextTime < horizon && guard++ < 32) {
      this.playStep(this.music.step, this.music.nextTime);
      this.music.step = (this.music.step + 1) % (16 * 4);
      this.music.nextTime += 60 / 124 / 4;
    }
  }

  playStep(step, t) {
    const bar = Math.floor(step / 16);
    const prog = [[33, [57, 60, 64]], [29, [53, 57, 60]], [36, [60, 64, 67]], [31, [55, 59, 62]]][bar % 4];
    const s = step % 16;
    if (s % 4 === 0) this.kick(t);
    if (s % 4 === 2) this.hat(t);
    if (s % 2 === 0) this.bassNote(prog[0], t, (60 / 124 / 4) * 1.8);
    const arpIndex = [0, 1, 2, 1, 0, 2, 1, 2][s % 8];
    this.arpNote(prog[1][arpIndex], t, (60 / 124 / 4) * 0.9);
  }

  kick(t) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(this.musicFilter);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  hat(t) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(f).connect(g).connect(this.musicFilter);
    src.start(t);
    src.stop(t + 0.06);
  }

  bassNote(midi, t, dur) {
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = hz(midi);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.Q.value = 3;
    filt.frequency.setValueAtTime(700, t);
    filt.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filt).connect(g).connect(this.musicFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  arpNote(midi, t, dur) {
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = hz(midi + 12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.musicFilter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
    return this.muted;
  }
}