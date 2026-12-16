// Startmenue: Fahrzeugwahl mit Leistungsdaten, Lackierung, Tageszeit, Wetter,
// Schwierigkeit, Grafikqualitaet, Neigungssteuerung und Bestenliste.

import { VEHICLE_ORDER, VEHICLES, PAINTS, vehicleSpecLines } from '../engine/vehicleSpecs.js';
import { loadSettings, saveSettings, loadScores, loadHighscore } from '../gameSettings.js';

export class Menu {
  constructor({ settings, onModel, onPaint, onMode, onWeather, onDifficulty, onQuality, onTilt, onStart }) {
    this.settings = settings;
    this.difficulty = settings.difficulty || 1;
    this.callbacks = { onModel, onPaint, onMode, onWeather, onDifficulty, onQuality, onTilt, onStart };
    this.el = {
      name: document.getElementById('car-name'),
      desc: document.getElementById('car-desc'),
      specs: document.getElementById('car-specs'),
      preview: document.querySelector('.garage-preview'),
      start: document.getElementById('btn-start'),
      scores: document.getElementById('menu-scores'),
      highscore: document.getElementById('menu-highscore')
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
      this.callbacks.onDifficulty(this.difficulty);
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
    if (this.el.start) this.el.start.addEventListener('click', () => this.callbacks.onStart(this.difficulty));
  }

  // Markiert aktive Buttons und zeigt Fahrzeugdaten
  refresh() {
    const s = this.settings;
    document.querySelectorAll('.car-btn').forEach((b) => b.classList.toggle('active', b.dataset.model === s.model));
    document.querySelectorAll('.paint-btn').forEach((b) => b.classList.toggle('active', b.dataset.paint === s.paint));
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === s.mode));
    document.querySelectorAll('.weather-btn').forEach((b) => b.classList.toggle('active', b.dataset.weather === s.weather));
    document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('active', String(b.dataset.diff) === String(s.difficulty || 1)));
    document.querySelectorAll('.quality-btn').forEach((b) => b.classList.toggle('active', String(b.dataset.quality) === String(s.quality)));
    document.querySelectorAll('.tilt-btn').forEach((b) => b.classList.toggle('active', String(s.tilt) === b.dataset.tilt));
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

  refreshScores() {
    if (!this.el.scores) return;
    const scores = loadScores();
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
    if (this.el.highscore) this.el.highscore.textContent = Math.floor(loadHighscore()).toLocaleString('de-DE');
  }
}
