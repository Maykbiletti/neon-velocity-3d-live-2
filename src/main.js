import * as THREE from 'three';
import { GameScene } from './engine/scene.js';
import { Track, curveOffset, curveYaw } from './engine/track.js';
import { Car, PAINTS } from './engine/car.js';
import { Obstacles } from './engine/obstacles.js';
import { AudioEngine } from './engine/audio.js';
import { HUD } from './ui/hud.js';

const HIGHSCORE_KEY = 'neon-velocity-3d-highscore';
const SCORES_KEY = 'neon-velocity-3d-scores';
const SETTINGS_KEY = 'neon-velocity-3d-settings';

const $ = (id) => document.getElementById(id);
const hud = new HUD();

// ---------- Lokale Speicherung ----------
function loadHighscore() {
  try {
    return parseInt(localStorage.getItem(HIGHSCORE_KEY) || '0', 10) || 0;
  } catch (err) {
    return 0;
  }
}

function saveHighscore(v) {
  try {
    localStorage.setItem(HIGHSCORE_KEY, String(Math.floor(v)));
  } catch (err) {
    /* Storage nicht verfügbar – ignorieren */
  }
}

function loadScores() {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter((s) => typeof s === 'number' && isFinite(s) && s > 0).slice(0, 5);
  } catch (err) {
    return [];
  }
}

function addScore(v) {
  const value = Math.floor(v);
  if (value <= 0) return { rank: -1, scores: loadScores() };
  const scores = loadScores();
  scores.push(value);
  scores.sort((a, b) => b - a);
  const top = scores.slice(0, 5);
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(top));
  } catch (err) {
    /* ignorieren */
  }
  return { rank: top.indexOf(value), scores: top };
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return {
      model: s.model === 'phantom' || s.model === 'viper' || s.model === 'titan' ? s.model : 'phantom',
      paint: PAINTS[s.paint] !== undefined ? s.paint : 'blue',
      mode: s.mode === 'day' || s.mode === 'night' || s.mode === 'auto' ? s.mode : 'auto'
    };
  } catch (err) {
    return { model: 'phantom', paint: 'blue', mode: 'auto' };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    /* ignorieren */
  }
}

// ---------- Speedlines (Canvas-Overlay) ----------
class SpeedLines {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0;
    this.h = 0;
    this.lines = [];
    this.resize();
    window.addEventListener('resize', () => this.resize());
    for (let i = 0; i < 56; i++) this.lines.push(this.newLine());
  }

  resize() {
    this.w = this.canvas.width = window.innerWidth;
    this.h = this.canvas.height = window.innerHeight;
  }

  newLine() {
    return {
      x: Math.random() * (this.w || 800),
      y: Math.random() * (this.h || 600),
      len: 30 + Math.random() * 80,
      speed: 500 + Math.random() * 900,
      alpha: 0.2 + Math.random() * 0.35
    };
  }

  update(dt, intensity) {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.w, this.h);
    if (intensity <= 0.03) {
      this.canvas.style.opacity = '0';
      return;
    }
    this.canvas.style.opacity = String(Math.min(1, intensity));
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (const l of this.lines) {
      l.y += l.speed * intensity * dt;
      if (l.y - l.len > this.h) {
        l.y = -l.len;
        l.x = Math.random() * this.w;
      }
      ctx.strokeStyle = 'rgba(170, 235, 255,' + (l.alpha * intensity * 0.8).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x, l.y + l.len);
      ctx.stroke();
    }
  }
}

// ---------- Boot ----------
function boot() {
  let scene3d;
  try {
    scene3d = new GameScene($('game-canvas'));
  } catch (err) {
    const panel = document.querySelector('#menu .panel');
    if (panel) {
      panel.innerHTML = '<h2>WebGL nicht verfügbar</h2><p class="tagline">NEON VELOCITY 3D benötigt einen Browser mit WebGL-Unterstützung.</p>';
    }
    $('menu').classList.remove('hidden');
    hud.el.hud.classList.add('hidden');
    return;
  }

  const settings = loadSettings();
  const track = new Track(scene3d.scene);
  const car = new Car(scene3d.scene, settings.model, settings.paint);
  const obstacles = new Obstacles(scene3d.scene);
  const audio = new AudioEngine();
  const speedLines = new SpeedLines($('speedlines'));

  const input = { left: false, right: false, boost: false, forward: false, brake: false };

  let state = 'menu';
  let difficulty = 1;
  let distance = 0;
  let combo = 0;
  let pickups = 0;
  let maxSpeedKmh = 0;
  let score = 0;
  let highscore = loadHighscore();
  let wasBoosting = false;
  let currentZone = 1;
  let shield = false;
  let magnetTimer = 0;
  let isDay = false;
  let dayMode = settings.mode; // 'auto' | 'day' | 'night'

  hud.setHighscore(highscore);
  hud.renderScores(loadScores(), 'menu');
  initMenu();

  // ---------- Menü: Auto, Farbe, Tag/Nacht ----------
  function initMenu() {
    // Autos
    document.querySelectorAll('.car-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.car-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        settings.model = btn.dataset.model;
        saveSettings(settings);
        rebuildCar();
      });
    });

    // Farben
    document.querySelectorAll('.paint-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.paint-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        settings.paint = btn.dataset.paint;
        saveSettings(settings);
        rebuildCar();
      });
    });

    // Tag/Nacht
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        settings.mode = btn.dataset.mode;
        dayMode = settings.mode;
        saveSettings(settings);
      });
    });

    // Gespeicherte Auswahl anzeigen
    document.querySelectorAll('.car-btn').forEach((b) => b.classList.toggle('active', b.dataset.model === settings.model));
    document.querySelectorAll('.paint-btn').forEach((b) => b.classList.toggle('active', b.dataset.paint === settings.paint));
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === settings.mode));
  }

  function rebuildCar() {
    car.setModel(settings.model, settings.paint);
  }

  // ---------- Menü-Buttons ----------
  $('btn-start').addEventListener('click', () => startGame());

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      difficulty = parseInt(btn.dataset.diff, 10);
    });
  });

  $('btn-resume').addEventListener('click', resume);
  $('btn-restart-pause').addEventListener('click', () => startGame());
  $('btn-menu-pause').addEventListener('click', goMenu);
  $('btn-restart').addEventListener('click', () => startGame());
  $('btn-menu').addEventListener('click', goMenu);

  $('btn-mute').addEventListener('click', () => {
    audio.init();
    const muted = audio.toggleMute();
    $('btn-mute').textContent = muted ? '✕' : '♪';
    $('btn-mute').setAttribute('aria-label', muted ? 'Ton aus' : 'Ton an');
  });

  // ---------- Tastatur ----------
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'boost',
    ArrowUp: 'forward', KeyW: 'forward',
    ArrowDown: 'brake', KeyS: 'brake'
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (KEYMAP[e.code]) {
      input[KEYMAP[e.code]] = true;
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state === 'playing') pause();
      else if (state === 'paused') resume();
    }
    if (e.code === 'Enter') {
      if (state === 'menu') startGame();
      else if (state === 'gameover') startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
  });

  // ---------- Touch ----------
  function bindTouch(id, key) {
    const btn = $(id);
    if (!btn) return;
    const set = (v) => { input[key] = v; };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
      btn.addEventListener(ev, () => set(false));
    });
  }

  bindTouch('touch-left', 'left');
  bindTouch('touch-right', 'right');
  bindTouch('touch-nitro', 'boost');
  bindTouch('touch-brake', 'brake');

  // ---------- Spiel-Lebenszyklus ----------
  function startGame() {
    audio.init();
    resetRun();
    state = 'playing';
    hud.show(state);
  }

  function resetRun() {
    car.reset();
    obstacles.reset();
    distance = 0;
    combo = 0;
    pickups = 0;
    maxSpeedKmh = 0;
    score = 0;
    wasBoosting = false;
    currentZone = 1;
    shield = false;
    magnetTimer = 0;
    isDay = false;
    car.setShield(false);
    scene3d.setDayNight(false);
    track.setDay(false);
    hud.badge('shield', false);
    hud.badge('magnet', false);
  }

  function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    audio.motorOff();
    hud.show(state);
  }

  function resume() {
    if (state !== 'paused') return;
    state = 'playing';
    hud.show(state);
  }

  function goMenu() {
    state = 'menu';
    audio.motorOff();
    hud.renderScores(loadScores(), 'menu');
    hud.show(state);
  }

  function gameOver() {
    state = 'gameover';
    audio.collision();
    audio.motorOff();
    scene3d.addShake(1.4);
    hud.flash('red');
    const isRecord = score > highscore;
    if (isRecord) {
      highscore = score;
      saveHighscore(highscore);
      hud.setHighscore(highscore);
    }
    const { rank, scores } = addScore(score);
    hud.showGameOver({ distance, highscore, maxSpeedKmh, pickups, scores, rank, record: isRecord });
    hud.show(state);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pause();
  });

  // ---------- Hauptschleife ----------
  const clock = new THREE.Clock();

  function update(delta) {
    const zone = track.getZone(distance);
    if (zone !== currentZone) {
      currentZone = zone;
      scene3d.setZone(zone);
      hud.showZone(zone);
      audio.zone();
    }

    // Tag/Nacht: auto = alle 2200 m wechseln, day/night = fix
    let day = isDay;
    if (dayMode === 'auto') {
      day = Math.floor(distance / 2200) % 2 === 1;
    } else if (dayMode === 'day') {
      day = true;
    } else {
      day = false;
    }
    if (day !== isDay) {
      isDay = day;
      scene3d.setDayNight(isDay);
      track.setDay(isDay);
      if (dayMode === 'auto') hud.fx(isDay ? 'TAGESLICHT' : 'NACHTEINBRUCH', 'good');
      audio.zone();
    }

    car.update(delta, input, zone, difficulty, distance);
    const boosting = car.boosting;

    const { nearMisses } = obstacles.update(delta, car, zone, difficulty, car.speed, magnetTimer > 0, isDay, distance);

    if (nearMisses > 0) {
      combo += nearMisses;
      hud.fx('NEAR MISS +' + nearMisses, 'combo');
      audio.nearMiss();
      scene3d.addShake(0.22);
    }

    const { hit, shieldBreak, collected, gotShield, gotMagnet, slick } = obstacles.checkCollisions(car, { shield }, distance);

    if (hit) {
      gameOver();
      return;
    }

    if (slick) {
      car.slippery = 1.5;
      hud.fx('RUTSCHIG!', 'bad');
      audio.slick();
      scene3d.addShake(0.3);
    }

    if (shieldBreak) {
      shield = false;
      car.setShield(false);
      hud.badge('shield', false);
      hud.fx('SCHILD VERBRAUCHT', 'bad');
      audio.shieldBreak();
      scene3d.addShake(0.8);
    }

    if (gotShield) {
      shield = true;
      car.setShield(true);
      hud.badge('shield', true);
      hud.fx('SCHILD AKTIV', 'good');
      audio.powerup();
    }

    if (gotMagnet) {
      magnetTimer = 6;
      hud.fx('MAGNET AKTIV', 'good');
      audio.powerup();
    }

    if (collected > 0) {
      combo += collected;
      pickups += collected;
      car.boost = Math.min(100, car.boost + collected * 22);
      hud.fx('+' + (collected * 22) + ' NITRO', 'good');
      audio.pickup();
      scene3d.addShake(0.25);
    }

    if (magnetTimer > 0) {
      magnetTimer = Math.max(0, magnetTimer - delta);
      if (magnetTimer === 0) hud.badge('magnet', false);
    }

    track.update(delta, car.speed, zone, distance);

    distance += car.speed * delta;
    const kmh = car.speed * 3.6;
    if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;

    const multiplier = 1 + Math.min(combo, 12) * 0.25;
    score = Math.floor(distance * multiplier);

    if (boosting && !wasBoosting) scene3d.addShake(0.3);
    wasBoosting = boosting;

    scene3d.update(delta, car, boosting, distance);
    audio.updateMotor(Math.min(1.5, car.speed / car.maxSpeed), boosting);

    if (car.wall) {
      combo = Math.floor(combo / 2);
      hud.flash('red');
      audio.collision();
      scene3d.addShake(0.5);
    }

    const intensity = Math.min(1, (car.speed / car.maxSpeed) * 0.65 + (boosting ? 0.45 : 0));
    speedLines.update(delta, intensity);

    hud.update({ speedKmh: kmh, distance, boost: car.boost, combo, multiplier, zone, magnetTime: magnetTimer });
  }

  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);

    if (state === 'menu') scene3d.idleRotate(delta);
    if (state === 'playing') update(delta);

    scene3d.render();
  }

  animate();
  hud.show(state);
}

boot();
