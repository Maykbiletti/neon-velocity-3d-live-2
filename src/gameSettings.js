// Lokale Speicherung: Highscore, Bestenliste und alle Menue-Einstellungen.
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
  musicVolume: 0.5      // 0..1
};

export function loadHighscore() {
  try { return parseInt(localStorage.getItem(HIGHSCORE_KEY) || '0', 10) || 0; } catch (e) { return 0; }
}

export function saveHighscore(v) {
  try { localStorage.setItem(HIGHSCORE_KEY, String(Math.floor(v))); } catch (e) { /* ignorieren */ }
}

export function loadScores() {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter((s) => typeof s === 'number' && isFinite(s) && s > 0).slice(0, 5);
  } catch (e) { return []; }
}

export function addScore(v) {
  const value = Math.floor(v);
  if (value <= 0) return { rank: -1, scores: loadScores() };
  const scores = loadScores();
  scores.push(value);
  scores.sort((a, b) => b - a);
  const top = scores.slice(0, 5);
  try { localStorage.setItem(SCORES_KEY, JSON.stringify(top)); } catch (e) { /* ignorieren */ }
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
        : DEFAULT_SETTINGS.musicVolume
    };
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignorieren */ }
}