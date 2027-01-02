// Startmenue: Fahrzeugwahl mit Leistungsdaten, Lackierung, Tageszeit, Wetter,
// Schwierigkeit, Grafikqualitaet, Neigungssteuerung, Musik, Endlos-Modus und
// Bestenliste. Bestenliste und Highscore gelten je Schwierigkeitsgrad.

import { VEHICLE_ORDER, VEHICLES, PAINTS, vehicleSpecLines } from '../engine/vehicleSpecs.js';
import { loadSettings, saveSettings, loadScores, loadHighscore } from '../gameSettings.js';

export class Menu {
  constructor({ settings, onModel, onPaint, onMode, onWeather, onDifficulty, onEndless, onQuality, onTilt, onMusic, onMusicVolume, onStart }) {
    this.settings = settings;
    this.difficulty = settings.difficulty || 1;
    this.endless = !!settings.endless;
    this.callbacks = { onModel, onPaint, onMode, onWeather, onDifficulty, onEndless, onQuality, onTilt, onMusic, onMusicVolume, onStart };
    this.el = {
      name: document.getElementById('car-name'),
      desc: document.getElementById('car-desc'),
      specs: document.getElementById('car-specs'),
      preview: document.querySelector('.garage-preview'),
      start: document.getElementById('btn-start'),
      scores: document.getElementById('menu-scores'),
      highscore: document.getElementById('menu-highscore'),
      volume: document.getElementById('music-volume')
    };
    this.bind();
    this.refresh();
  }

  bind() {
    const q = (sel) => document.querySelectorAll(sel);
    q('.car-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.model = btn.dataset.model;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onModel(btn.dataset.model);
    }));
    q('.paint-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.paint = btn.dataset.paint;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onPaint(btn.dataset.paint);
    }));
    q('.mode-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.mode = btn.dataset.mode;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onMode(btn.dataset.mode);
    }));
    q('.weather-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.weather = btn.dataset.weather;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onWeather(btn.dataset.weather);
    }));
    q('.diff-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.difficulty = parseInt(btn.dataset.diff, 10) || 1;
      this.settings.difficulty = this.difficulty;
      saveSettings(this.settings);
      this.refresh();
      // Die Bestenliste haengt an der Stufe: nach dem Wechsel neu aufbauen.
      this.refreshScores();
      this.callbacks.onDifficulty(this.difficulty);
    }));
    q('.endless-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.endless = parseInt(btn.dataset.endless, 10) ? true : false;
      this.settings.endless = this.endless ? 1 : 0;
      saveSettings(this.settings);
      this.refresh();
      // Andere Bestenliste (Endlos / normal)
      this.refreshScores();
      this.callbacks.onEndless(this.endless);
    }));
    q('.quality-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.quality = btn.dataset.quality;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onQuality(btn.dataset.quality);
    }));
    q('.tilt-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.tilt = parseInt(btn.dataset.tilt, 10) ? 1 : 0;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onTilt(!!this.settings.tilt);
    }));
    q('.ghost-btn').forEach((btn) => btn.addEventListener('click', () => {
      this.settings.ghost = parseInt(btn.dataset.ghost, 10) ? 1 : 0;
      saveSettings(this.settings);
      this.refresh();
    }));
    q('.music-btn').forEach((btn) => btn.addEventListener('click', () => {
      const on = parseInt(btn.dataset.music, 10) ? 1 : 0;
      this.settings.music = on;
      saveSettings(this.settings);
      this.refresh();
      this.callbacks.onMusic(on);
    }));
    if (this.el.volume) {
      this.el.volume.addEventListener('input', () => {
        const v = Math.max(0, Math.min(1, (parseInt(this.el.volume.value, 10) || 0) / 100));
        this.settings.musicVolume = v;
        saveSettings(this.settings);
        this.callbacks.onMusicVolume(v);
      });
    }
    if (this.el.start) this.el.start.addEventListener('click', () => this.callbacks.onStart(this.difficulty));
  }

  // Markiert die aktive Auswahl sichtbar und fuer Screenreader
  refresh() {
    const s = this.settings;
    const mark = (sel, test) => document.querySelectorAll(sel).forEach((b) => {
      const on = test(b);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    mark('.car-btn', (b) => b.dataset.model === s.model);
    mark('.paint-btn', (b) => b.dataset.paint === s.paint);
    mark('.mode-btn', (b) => b.dataset.mode === s.mode);
    mark('.weather-btn', (b) => b.dataset.weather === s.weather);
    mark('.diff-btn', (b) => String(b.dataset.diff) === String(s.difficulty || 1));
    mark('.endless-btn', (b) => String(s.endless ? 1 : 0) === b.dataset.endless);
    mark('.quality-btn', (b) => String(b.dataset.quality) === String(s.quality));
    mark('.tilt-btn', (b) => String(s.tilt) === b.dataset.tilt);
    mark('.music-btn', (b) => String(s.music === 0 ? 0 : 1) === b.dataset.music);
    mark('.ghost-btn', (b) => String(s.ghost ? 1 : 0) === b.dataset.ghost);
    if (this.el.volume) {
      const vol = s.musicVolume === undefined ? 0.5 : s.musicVolume;
      this.el.volume.value = String(Math.round(vol * 100));
    }
    const spec = VEHICLES[s.model] || VEHICLES.phantom;
    if (this.el.name) this.el.name.textContent = spec.name;
    if (this.el.desc) this.el.desc.textContent = spec.tagline + ' · ' + (PAINTS[s.paint] ? PAINTS[s.paint].name : '');
    if (this.el.specs) {
      this.el.specs.innerHTML = '';
      for (const [k, v] of vehicleSpecLines(spec)) {
        const dt = document.createElement('dt');
        dt.textContent = k;
        const dd = document.createElement('dd');
        dd.textContent = v;
        this.el.specs.appendChild(dt);
        this.el.specs.appendChild(dd);
      }
    }
  }

  // Bestenliste und Highscore der gewaehlten Schwierigkeitsstufe (und des
  // gewaehlten Modus) anzeigen.
  refreshScores() {
    if (!this.el.scores) return;
    const scores = loadScores(this.difficulty, this.endless);
    this.el.scores.innerHTML = '';
    if (scores.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Noch keine Rennen – setz den ersten Rekord!';
      this.el.scores.appendChild(li);
    } else {
      scores.forEach((v, i) => {
        const li = document.createElement('li');
        if (i === 0) li.className = 'top1';
        const label = document.createElement('span');
        label.textContent = Math.floor(v).toLocaleString('de-DE') + ' Pkt.';
        li.appendChild(label);
        this.el.scores.appendChild(li);
      });
    }
    if (this.el.highscore) {
      this.el.highscore.textContent = Math.floor(loadHighscore(this.difficulty, this.endless)).toLocaleString('de-DE');
    }
  }
}
