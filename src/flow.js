// Spielablauf: Menue, Fahrt, Pause, Game Over und die Hauptschleife.
// Verbindet Szene, Fahrzeug, Verkehr, Hindernisse, Audio, Eingabe und HUD.
//
// Endlos-Modus: Die Zone waechst ueber 3 hinaus unbegrenzt weiter (Dichte und
// Tempo steigen, Farbwelt rotiert). Eigene Bestenliste je Stufe (Suffix -e).

import * as THREE from 'three';
import { Car } from './engine/car.js';
import { Traffic } from './engine/traffic.js';
import { Obstacles } from './engine/obstacles.js';
import { AudioEngine } from './engine/audio.js';
import { Ghost } from './engine/ghost.js';
import { SpeedLines } from './ui/speedlines.js';
import { Input } from './ui/input.js';
import { Menu } from './ui/menu.js';
import { HUD } from './ui/hud.js';
import { GaragePreview } from './ui/preview.js';
import { loadSettings, saveSettings, loadHighscore, saveHighscore, addScore, loadScores } from './gameSettings.js';
import { VEHICLES } from './engine/vehicleSpecs.js';

const WEATHER_WET = { sun: 0.0, rain: 0.85, fog: 0.35 };

// Feste Simulationsschrittweite. Die Physik darf nicht am Bildtakt haengen:
// bei niedriger Bildrate friert ein gedeckelter Zeitschritt das Spiel in
// Zeitlupe ein. Deshalb laeuft die Simulation in konstanten Schritten, die
// Bildrate bestimmt nur die Darstellung.
const FIXED_STEP = 1 / 60;
const MAX_CATCHUP = 1.0;      // hoechstens eine Sekunde pro Bild aufholen

// Zonenwechsel-Abstaende im normalen Modus
const ZONE1_END = 1200;
const ZONE2_END = 3000;
// Im Endlos-Modus wird die Zone alle 900 m gesteigert.
const ENDLESS_ZONE_STEP = 900;
// Verkehrsdichte je Stufe: 11 / 14 / 17; im Endlos-Modus zusaetzlich pro Zone.
const TRAFFIC_BASE = 11;
const TRAFFIC_PER_DIFF = 3;
const TRAFFIC_PER_ZONE = 1;

// Naechste Punktzahl fuer die aktuelle Distanz, an der die Zone wechselt.
function zoneLimit(distance, endless) {
  if (!endless) return distance < ZONE1_END ? 1 : distance < ZONE2_END ? 2 : 3;
  return Math.floor(distance / ENDLESS_ZONE_STEP) + 1;
}

export class GameFlow {
  constructor(scene3d, car, hud) {
    this.scene3d = scene3d;
    this.car = car;
    this.hud = hud;
    this.settings = loadSettings();
    this.traffic = new Traffic(scene3d.scene);
    this.obstacles = new Obstacles(scene3d.scene);
    this.audio = new AudioEngine();
    this.ghost = new Ghost(scene3d.scene);
    this.speedLines = new SpeedLines(document.getElementById('speedlines'));
    this.input = new Input();
    this.clock = new THREE.Clock();

    this.state = 'menu';
    // Schwierigkeit kommt aus den gespeicherten Einstellungen, nicht mehr fix 1
    this.difficulty = this.settings.difficulty || 1;
    this.endless = !!this.settings.endless;
    this.distance = 0;
    this.combo = 0;
    this.pickups = 0;
    this.maxSpeedKmh = 0;
    this.score = 0;
    // Highscore gilt je Schwierigkeitsstufe (und getrennt fuer Endlos)
    this.highscore = loadHighscore(this.difficulty, this.endless);
    this.zone = 1;
    this.time = 0;
    this.dayMode = 'night';
    this.isDay = false;
    this.wet = 0.85;
    this.cycleStart = 0;
    this.menuCar = car;
    this.pausedByVisibility = false;
    this.accumulator = 0;
  }

  init() {
    // Fahrzeug aus gespeicherter Einstellung aufbauen
    this.car.setModel(this.settings.model, this.settings.paint);
    this.preview = new GaragePreview(document.querySelector('.garage-preview'));
    this.preview.setModel(this.settings.model, this.settings.paint);
    this.preview.attachRenderer(this.scene3d.renderer, this.scene3d);
    this.applySettings();

    this.menu = new Menu({
      settings: this.settings,
      onModel: (id) => this.selectModel(id),
      onPaint: (id) => this.selectPaint(id),
      onMode: (mode) => { this.dayMode = mode; this.applySettings(); },
      onWeather: (w) => { this.applySettings(); },
      onDifficulty: (d) => {
        this.difficulty = d;
        // Stufe gewechselt: Vergleichsbasis fuer den Rekord neu laden
        this.highscore = loadHighscore(d, this.endless);
      },
      onEndless: (on) => {
        this.endless = !!on;
        this.settings.endless = this.endless ? 1 : 0;
        saveSettings(this.settings);
        // Modus gewechselt: andere Bestenliste
        this.highscore = loadHighscore(this.difficulty, this.endless);
      },
      onQuality: (q) => this.applyQualitySetting(q),
      onTilt: (on) => this.input.setTilt(on),
      onMusic: (on) => this.applyMusic(),
      onMusicVolume: (v) => this.applyMusic(),
      onStart: (d) => { this.difficulty = d; this.startGame(); }
    });
    this.menu.refreshScores();

    this.bindButtons();
    this.input.onAction = (act) => this.onAction(act);
    this.input.attachPreview(document.querySelector('.garage-preview'));
    this.input.setTilt(!!this.settings.tilt);

    // Browser starten Audio erst nach einer Eingabe: die erste Beruehrung oder
    // Taste schaltet den Ton frei und startet die Musik, wenn sie aktiv ist.
    const unlockAudio = () => {
      this.audio.init();
      this.applyMusic();
    };
    document.addEventListener('pointerdown', unlockAudio, { once: true });
    document.addEventListener('keydown', unlockAudio, { once: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') {
        this.pausedByVisibility = true;
        this.pause();
      }
    });

    this.hud.show('menu');
    this.scene3d.enterMenu(this.car);
    this.loop();
  }

  bindButtons() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    on('btn-resume', () => this.resume());
    on('btn-restart-pause', () => this.startGame());
    on('btn-menu-pause', () => this.goMenu());
    on('btn-restart', () => this.startGame());
    on('btn-menu', () => this.goMenu());
    on('btn-pause', () => this.pause());
    on('btn-mute', () => {
      this.audio.init();
      const muted = this.audio.toggleMute();
      const b = document.getElementById('btn-mute');
      b.textContent = muted ? '✕' : '♪';
      b.setAttribute('aria-label', muted ? 'Ton aus' : 'Ton an');
    });
  }

  onAction(act) {
    if (act === 'pause') {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
    } else if (act === 'enter') {
      if (this.state === 'menu' || this.state === 'gameover') this.startGame();
    } else if (act === 'mute') {
      const b = document.getElementById('btn-mute');
      if (b) b.click();
    } else if (act === 'camera') {
      this.scene3d.chase.invertLook = this.scene3d.chase.invertLook > 0.3 ? 0 : 0.6;
    }
  }

  selectModel(id) {
    this.car.setModel(id, this.settings.paint);
    this.preview.setModel(id, this.settings.paint);
    this.scene3d.enterMenu(this.car);
  }

  selectPaint(id) {
    this.car.setPaint(id);
    this.preview.setPaint(id);
  }

  applySettings() {
    const s = this.settings;
    if (s.mode === 'day') this.dayMode = 'day';
    else if (s.mode === 'night') this.dayMode = 'night';
    else this.dayMode = 'cycle';
    this.wet = WEATHER_WET[s.weather] !== undefined ? WEATHER_WET[s.weather] : 0.5;
    this.scene3d.setWetness(this.wet);
    this.applyDayNow();
    if (s.quality !== 'auto') this.applyQualitySetting(s.quality);
    this.applyMusic();
  }

  // Musik an/aus und Lautstaerke aus den Einstellungen anwenden.
  // Ohne freigeschaltetes Audio (vor der ersten Eingabe) passiert nichts.
  applyMusic() {
    if (!this.audio.ctx) return;
    const s = this.settings;
    const vol = s.musicVolume === undefined ? 0.5 : s.musicVolume;
    this.audio.setMusicVolume(vol);
    if (s.music === 0) this.audio.stopMusic();
    else this.audio.startMusic();
  }

  applyDayNow() {
    let day = false;
    if (this.dayMode === 'day') day = true;
    else if (this.dayMode === 'night') day = false;
    else day = this.computeCycleDay();
    this.isDay = day;
    this.scene3d.setDayNight(day);
  }

  computeCycleDay() {
    // Wechsel alle 60 Sekunden Fahrtzeit (weich ueberblendet)
    const phase = Math.floor(this.time / 60) % 2;
    return phase === 1;
  }

  applyQualitySetting(q) {
    if (q === 'auto') {
      this.scene3d.quality.auto = true;
      return;
    }
    this.scene3d.quality.auto = false;
    this.scene3d.quality.setLevel(parseInt(q, 10));
    this.scene3d.applyQuality();
  }

  // ---------- Spielstart ----------
  startGame() {
    this.audio.init();
    this.applyMusic();
    // Bestenliste beim Start neu laden (Modus kann sich geaendert haben)
    this.highscore = loadHighscore(this.difficulty, this.endless);
    this.resetRun();
    this.state = 'playing';
    this.hud.show('playing');
    this.scene3d.enterGame(this.car);
    this.scene3d.setZone(1);
    this.scene3d.setDayNight(this.isDay);
    this.scene3d.setWetness(this.wet);
  }

  resetRun() {
    this.distance = 0;
    this.combo = 0;
    this.pickups = 0;
    this.maxSpeedKmh = 0;
    this.score = 0;
    this.zone = 1;
    this.time = 0;
    this.shield = false;
    this.magnetTimer = 0;
    // Nach einem Neustart darf keine Restzeit der alten Bilder nachlaufen:
    // vorher schluckte der Akkumulator beim Neustart bis zu eine Sekunde.
    this.accumulator = 0;
    this.isDay = this.dayMode === 'day' ? true : this.dayMode === 'night' ? false : false;
    this.wet = WEATHER_WET[this.settings.weather] !== undefined ? WEATHER_WET[this.settings.weather] : 0.5;
    this.car.reset(40, 6.1);
    this.car.setShield(false);
    // Schwierigkeit wirkt ab dem ersten Bild: Verkehrsdichte 11 / 14 / 17
    // Fahrzeuge (leicht / mittel / extrem).
    const d = Math.max(1, Math.min(3, Math.round(Number(this.difficulty) || 2)));
    this.traffic.targetCount = TRAFFIC_BASE + (d - 1) * TRAFFIC_PER_DIFF;
    this.traffic.reset(this.car.s);
    this.obstacles.reset(this.car.s);
    this.hud.badge('shield', false);
    this.hud.badge('magnet', false);
    this.input.clear();
    // Geist: beste eigene Fahrt abspielen, neuen Lauf aufzeichnen
    this.ghost.startRun();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.motorOff();
    // Gehaltene Tasten loesen: sonst zieht das Auto nach dem Weiter mit
    // Eingaben weiter, die waehrend der Pause gedrueckt wurden.
    this.input.clear();
    // Laufdaten der aktuellen Fahrt im Pausen-Panel zeigen
    this.hud.showPauseStats({
      distance: this.distance, score: this.score, zone: this.zone,
      difficulty: this.difficulty, maxSpeedKmh: this.maxSpeedKmh, pickups: this.pickups
    });
    this.hud.show('paused');
  }

  resume() {
    if (this.state !== 'paused') return;
    // Die Uhr lief waehrend der Pause weiter. Den aufgelaufenen Zeitsprung
    // verwerfen, sonst holt die Simulation nach dem Weiter bis zu eine
    // Sekunde in einem Bild auf und das Auto springt nach vorn.
    this.clock.getDelta();
    this.accumulator = 0;
    this.state = 'playing';
    this.hud.show('playing');
  }

  goMenu() {
    this.state = 'menu';
    this.audio.motorOff();
    this.input.clear();
    this.ghost.hide();
    this.hud.show('menu');
    this.menu.refresh();
    this.menu.refreshScores();
    this.scene3d.enterMenu(this.car);
  }

  gameOver(reason) {
    this.state = 'gameover';
    this.audio.collision();
    this.audio.motorOff();
    this.scene3d.addShake(1.4);
    this.hud.flash('red');
    // Rekord und Bestenliste zaehlen innerhalb der gespielten Stufe (und des
    // gewaehlten Modus).
    const isRecord = this.score > this.highscore;
    if (isRecord) {
      this.highscore = this.score;
      saveHighscore(this.highscore, this.difficulty, this.endless);
      this.hud.setHighscore(this.highscore);
    }
    const { rank, scores } = addScore(this.score, this.difficulty, this.endless);
    // Laufende Fahrt als neuen Geist sichern, wenn sie die beste ist
    const ghostSaved = this.ghost.submit(this.score, this.settings.model, this.settings.paint);
    this.hud.showGameOver({
      distance: this.distance, highscore: this.highscore, maxSpeedKmh: this.maxSpeedKmh,
      pickups: this.pickups, scores, rank, record: isRecord, ghost: ghostSaved
    });
    this.hud.show('gameover');
  }

  // ---------- Hauptschleife ----------
  loop = () => {
    requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();          // echte Bildzeit fuer die Qualitaetsmessung
    const frameDt = Math.min(raw, MAX_CATCHUP);
    // Optik (Kamera-Feder, Partikel, Nebel) rechnet mit explizitem Euler und
    // darf deshalb nie einen grossen Zeitschritt bekommen – sonst schiesst die
    // Feder ueber und das Bild wird schwarz. Nur die Simulation holt auf.
    const visualDt = Math.min(raw, 0.05);
    if (this.state === 'menu') {
      this.updateMenu(visualDt);
    } else if (this.state === 'playing') {
      this.updatePlay(frameDt, visualDt);
    }
    this.scene3d.frameTime = raw;
    this.scene3d.render();
  };

  updateMenu(delta) {
    this.time += delta;
    this.applyDayNow();
    // Vorschau: Ziehen dreht das Fahrzeug, sonst langsame Drehung
    if (this.input.drag.delta !== 0) {
      this.scene3d.chase.orbit += this.input.drag.delta;
      this.input.drag.delta = 0;
    }
    this.scene3d.updateMenu(delta, this.car);
  }

  updatePlay(delta, visualDt) {
    // Simulation in festen Schritten; die Restzeit bleibt im Akkumulator.
    this.accumulator += delta;
    if (this.accumulator > MAX_CATCHUP) this.accumulator = MAX_CATCHUP;
    let steps = 0;
    while (this.accumulator >= FIXED_STEP) {
      this.accumulator -= FIXED_STEP;
      this.simulate(FIXED_STEP);
      steps++;
      if (this.state !== 'playing') break;      // Game Over bricht ab
      if (steps >= 120) { this.accumulator = 0; break; }
    }
    if (this.state === 'playing') this.present(visualDt === undefined ? delta : visualDt);
  }

  // Ein Simulationsschritt: Physik, Verkehr, Hindernisse, Kollisionen, Punkte.
  simulate(delta) {
    this.time += delta;
    const car = this.car;

    // Zone aus der Distanz: normal 1..3, Endlos unbegrenzt weiter
    const zone = zoneLimit(this.distance, this.endless);
    if (zone !== this.zone) {
      this.zone = zone;
      this.scene3d.setZone(zone);
      this.hud.showZone(zone);
      this.audio.zone();
      // Endlos: mit jeder Zone steigt auch die Verkehrsdichte (gedeckelt).
      if (this.endless && zone > 1) {
        const d = Math.max(1, Math.min(3, Math.round(Number(this.difficulty) || 2)));
        this.traffic.targetCount = Math.min(26, TRAFFIC_BASE + (d - 1) * TRAFFIC_PER_DIFF + zone * TRAFFIC_PER_ZONE);
      }
    }

    // Tageszeit
    if (this.dayMode === 'cycle') {
      const day = this.computeCycleDay();
      if (day !== this.isDay) {
        this.isDay = day;
        this.scene3d.setDayNight(day);
        this.hud.fx(day ? 'TAGESLICHT' : 'NACHTEINBRUCH', 'good');
      }
    }

    // Eingaben und Physik
    const input = this.input.read();
    car.update(delta, input);
    this.ghost.recordSample(this.time, car.s, car.lat, car.psi);
    if (car.speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = car.speedKmh;
    this.distance = Math.max(this.distance, car.s - 40);

    // Verkehr
    const grip = 1 - (this.wet > 0.5 ? 0.12 : 0);
    this.traffic.update(delta, car.s, car.lat, car.speed, grip);

    // Hindernisse: Die Schwierigkeitsstufe verschiebt die effektive Zone um
    // eine Stufe – leicht: Hindernisse wie eine Zone frueher (weiterer
    // Abstand, spaeter Pendel und Laser-Gates), extrem: wie eine Zone spaeter.
    // Im Endlos-Modus bleibt die effektive Zone mindestens 1.
    const diffZone = this.endless
      ? Math.max(1, zone + (this.difficulty - 2))
      : Math.max(1, Math.min(3, zone + (this.difficulty - 2)));
    const obs = this.obstacles.update(delta, car, diffZone, this.difficulty, this.isDay ? 1 : 0);
    if (obs.nearMisses > 0) {
      this.combo += obs.nearMisses;
      this.hud.fx('NEAR MISS +' + obs.nearMisses, 'combo');
      this.audio.nearMiss();
      this.scene3d.addShake(0.22);
    }

    // Kollisionen Verkehr
    const hitTraffic = this.traffic.checkCollision(car.s, car.lat, car.cfg.length, car.cfg.width);
    if (hitTraffic) {
      this.gameOver('traffic');
      return;
    }

    // Kollisionen Hindernisse
    const res = this.obstacles.checkCollisions(
      { s: car.s, lat: car.lat, length: car.cfg.length, width: car.cfg.width },
      { shield: this.shield }
    );
    if (res.hit) {
      this.gameOver('obstacle');
      return;
    }
    if (res.slick) {
      car.physics.slippery = 1.6;
      this.hud.fx('RUTSCHIG!', 'bad');
      this.audio.slick();
      this.scene3d.addShake(0.3);
    }
    if (res.shieldBreak) {
      this.shield = false;
      car.setShield(false);
      this.hud.badge('shield', false);
      this.hud.fx('SCHILD VERBRAUCHT', 'bad');
      this.audio.shieldBreak();
      this.scene3d.addShake(0.8);
    }
    if (res.gotShield) {
      this.shield = true;
      car.setShield(true);
      this.hud.badge('shield', true);
      this.hud.fx('SCHILD AKTIV', 'good');
      this.audio.powerup();
    }
    if (res.gotMagnet) {
      this.magnetTimer = 6;
      this.hud.fx('MAGNET AKTIV', 'good');
      this.audio.powerup();
    }
    if (res.collected > 0) {
      this.combo += res.collected;
      this.pickups += res.collected;
      car.boost = Math.min(100, car.boost + res.collected * 22);
      this.hud.fx('+' + (res.collected * 22) + ' NITRO', 'good');
      this.audio.pickup();
      this.scene3d.addShake(0.25);
    }
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - delta);
      if (this.magnetTimer === 0) this.hud.badge('magnet', false);
    }

    // Wandkontakt
    if (car.wall) {
      this.combo = Math.floor(this.combo / 2);
      this.hud.flash('red');
      this.audio.collision();
      this.scene3d.addShake(0.5);
    }

    // Score
    const multiplier = 1 + Math.min(this.combo, 12) * 0.25;
    this.score = Math.floor(this.distance * multiplier);
  }

  // Darstellung: Szene, Audio, HUD – einmal pro Bild, unabhaengig vom Sim-Takt.
  present(delta) {
    const car = this.car;
    const multiplier = 1 + Math.min(this.combo, 12) * 0.25;
    this.scene3d.update(delta, car);
    this.ghost.update(this.time);
    this.audio.updateMotor(Math.min(1.4, car.speed / car.maxSpeed), car.boosting);
    const intensity = Math.min(1, Math.pow(car.speed / car.maxSpeed, 2) * 0.55 + (car.boosting ? 0.4 : 0));
    this.speedLines.update(delta, intensity);
    this.hud.update({
      speedKmh: car.speedKmh, distance: this.distance, boost: car.boost, combo: this.combo,
      multiplier, zone: this.zone, magnetTime: this.magnetTimer, quality: this.scene3d.quality.name
    });
  }
}
