import * as THREE from 'three';
import { GameScene } from './engine/scene.js';
import { Track } from './engine/track.js';
import { Car } from './engine/car.js';
import { Obstacles } from './engine/obstacles.js';
import { AudioEngine } from './engine/audio.js';
import { HUD } from './ui/hud.js';

const HIGHSCORE_KEY = 'neon-velocity-3d-highscore';

const $ = (id) => document.getElementById(id);
const hud = new HUD();

function boot() {
  let scene3d = null;
  try {
    scene3d = new GameScene($('game-canvas'));
  } catch (err) {
    scene3d = null;
  }

  if (!scene3d) {
    const panel = document.querySelector('#menu .panel');
    if (panel) {
      panel.innerHTML = '<h2>WebGL nicht verfügbar</h2><p class="tagline">NEON VELOCITY 3D benötigt einen Browser mit WebGL-Unterstützung.</p>';
    }
    $('menu').classList.remove('hidden');
    hud.el.hud.classList.add('hidden');
    return;
  }

  const track = new Track(scene3d.scene);
  const car = new Car(scene3d.scene);
  const obstacles = new Obstacles(scene3d.scene);
  const audio = new AudioEngine();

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

  function loadHighscore() {
    try {
      return parseInt(localStorage.getItem(HIGHSCORE_KEY) || '0', 10) || 0;
    } catch (err) {
      return 0;
    }
  }

  function saveHighscore() {
    try {
      localStorage.setItem(HIGHSCORE_KEY, String(Math.floor(highscore)));
    } catch (err) {
      /* Storage nicht verfügbar – ignorieren */
    }
  }

  hud.setHighscore(highscore);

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
    const set = (v) => { input[key] = v; };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
      btn.addEventListener(ev, () => set(false));
    });
  }

  bindTouch('touch-left', 'left');
  bindTouch('touch-right', 'right');
  bindTouch('touch-nitro', 'boost');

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
    hud.show(state);
  }

  function gameOver() {
    state = 'gameover';
    audio.collision();
    audio.motorOff();
    scene3d.addShake(1.4);
    if (score > highscore) {
      highscore = score;
      saveHighscore();
      hud.setHighscore(highscore);
    }
    hud.showGameOver({ distance, highscore, maxSpeedKmh, pickups });
    hud.show(state);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pause();
  });

  // ---------- Hauptschleife ----------
  const clock = new THREE.Clock();

  function update(delta) {
    const zone = track.getZone(distance);
    scene3d.setZone(zone);

    car.update(delta, input, zone, difficulty);
    const boosting = car.boosting;

    obstacles.update(delta, car, zone, difficulty, car.speed);
    const { hit, collected } = obstacles.checkCollisions(car);

    if (hit) {
      gameOver();
      return;
    }

    if (collected > 0) {
      combo += collected;
      pickups += collected;
      car.boost = Math.min(100, car.boost + collected * 22);
      audio.pickup();
      scene3d.addShake(0.25);
    }

    track.update(delta, car.speed, zone);

    distance += car.speed * delta;
    const kmh = car.speed * 3.6;
    if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;

    const multiplier = 1 + Math.min(combo, 12) * 0.25;
    score = Math.floor(distance * multiplier);

    if (boosting && !wasBoosting) scene3d.addShake(0.3);
    wasBoosting = boosting;

    scene3d.update(delta, car, boosting);
    audio.updateMotor(Math.min(1.5, car.speed / car.maxSpeed), boosting);

    if (car.wall) {
      combo = Math.floor(combo / 2);
      audio.collision();
      scene3d.addShake(0.5);
    }

    hud.update({ speedKmh: kmh, distance, boost: car.boost, combo, multiplier, zone });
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
