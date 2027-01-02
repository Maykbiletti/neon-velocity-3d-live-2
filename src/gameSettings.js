// Lokale Speicherung: Highscore, Bestenliste und alle Menue-Einstellungen.
// Highscore und Bestenliste laufen getrennt je Schwierigkeitsgrad (1/2/3)
// und getrennt fuer den Endlos-Modus (Suffix -e).
// Fehlertolerant (privater Modus / gesperrter Speicher).

const HIGHSCORE_KEY = 'neon-velocity-3d-highscore';
const SCORES_KEY = 'neon-velocity-3d-scores';
const SETTINGS_KEY = 'neon-velocity-3d-settings-v2';

import { PAINTS, VEHICLES } from './engine/vehicleSpecs.js';

export const DEFAULT_SETTINGS = {
  model: 'phantom',
  paint: 'blue',
  mode: 'night',        // 'cycle' | 'day' | 'night'
  weather: 'rain',      // 'sun' | 'rain' | 'fog'
  quality: 'auto',      // 'auto' | '0'..'3'
  difficulty: 1,        // 1 = leicht, 2 = mittel, 3 = extrem
  tilt: 0,
  music: 1,             // 1 = Musik an, 0 = aus
  musicVolume: 0.5,     // 0..1
  endless: 0,           // 1 = Endlos-Modus, 0 = aus
  ghost: 0              // 1 = Geist des Bestlaufs faehrt mit, 0 = aus
};

// Schwierigkeit auf 1..3 begrenzen, damit jede Stufe genau einen Schluessel hat.
export function normalizeDifficulty(d) {
  const n = Math.round(Number(d));
  return n === 2 || n === 3 ? n : 1;
}

function keyFor(base, difficulty, endless) {
  return base + '-d' + normalizeDifficulty(difficulty) + (endless ? '-e' : '');
}

export function loadHighscore(difficulty = 1, endless = false) {
  try { return parseInt(localStorage.getItem(keyFor(HIGHSCORE_KEY, difficulty, endless)) || '0', 10) || 0; }
  catch (e) { return 0; }
}

export function saveHighscore(v, difficulty = 1, endless = false) {
  try {
    // Nie einen besseren Wert ueberschreiben, der schon auf dieser Stufe steht.
    const value = Math.max(Math.floor(v), loadHighscore(difficulty, endless));
    localStorage.setItem(keyFor(HIGHSCORE_KEY, difficulty, endless), String(value));
  } catch (e) { /* ignorieren */ }
}

export function loadScores(difficulty = 1, endless = false) {
  try {
    const raw = localStorage.getItem(keyFor(SCORES_KEY, difficulty, endless));
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter((s) => typeof s === 'number' && isFinite(s) && s > 0).slice(0, 5);
  } catch (e) { return []; }
}

export function addScore(v, difficulty = 1, endless = false) {
  const value = Math.floor(v);
  if (value <= 0) return { rank: -1, scores: loadScores(difficulty, endless) };
  const scores = loadScores(difficulty, endless);
  scores.push(value);
  scores.sort((a, b) => b - a);
  const top = scores.slice(0, 5);
  try { localStorage.setItem(keyFor(SCORES_KEY, difficulty, endless), JSON.stringify(top)); } catch (e) { /* ignorieren */ }
  return { rank: top.indexOf(value), scores: top };
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return {
      model: VEHICLES[s.model] ? s.model : DEFAULT_SETTINGS.model,
      paint: PAINTS[s.paint] ? s.paint : DEFAULT_SETTINGS.paint,
      mode: ['cycle', 'day', 'night'].includes(s.mode) ? s.mode : DEFAULT_SETTINGS.mode,
      weather: ['sun', 'rain', 'fog'].includes(s.weather) ? s.weather : DEFAULT_SETTINGS.weather,
      quality: s.quality === 'auto' || ['0', '1', '2', '3'].includes(String(s.quality)) ? String(s.quality) : 'auto',
      difficulty: [1, 2, 3].includes(s.difficulty) ? s.difficulty : DEFAULT_SETTINGS.difficulty,
      tilt: s.tilt ? 1 : 0,
      music: s.music === 0 ? 0 : 1,
      musicVolume: typeof s.musicVolume === 'number' && isFinite(s.musicVolume)
        ? Math.max(0, Math.min(1, s.musicVolume))
        : DEFAULT_SETTINGS.musicVolume,
      endless: s.endless ? 1 : 0,
      ghost: s.ghost ? 1 : 0
    };
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignorieren */ }
}
