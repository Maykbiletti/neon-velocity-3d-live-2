// HUD- und Menue-Anbindung: nur Darstellung, keine Spiellogik.
// Alle Elemente werden ueber IDs aus index.html angesprochen.

export class HUD {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      speed: $('hud-speed'),
      distance: $('hud-distance'),
      combo: $('hud-combo'),
      fps: $('hud-fps'),
      zone: $('hud-zone'),
      boostFill: $('boost-fill'),
      boostBar: $('boost-bar'),
      quality: $('hud-quality'),
      menu: $('menu'),
      pause: $('pause'),
      gameover: $('gameover'),
      touch: $('touch-controls'),
      menuHighscore: $('menu-highscore'),
      menuScores: $('menu-scores'),
      goScores: $('go-scores'),
      goRank: $('go-rank'),
      goDistance: $('go-distance'),
      goHighscore: $('go-highscore'),
      goMaxspeed: $('go-maxspeed'),
      goPickups: $('go-pickups'),
      shieldBadge: $('hud-shield'),
      magnetBadge: $('hud-magnet'),
      magnetTime: $('hud-magnet-time'),
      flash: $('flash'),
      fxText: $('fx-text'),
      zoneBanner: $('zone-banner'),
      btnPause: $('btn-pause'),
      btnMute: $('btn-mute'),
      btnTilt: $('btn-tilt'),
      btnView: $('btn-view')
    };
    this.buildPauseStats();
    this.isTouch = window.matchMedia('(pointer: coarse)').matches;
    this.frame = 0;
    this.lastFpsTime = performance.now();
    this.fpsValue = 60;
  }

  // Statistikblock im Pausen-Panel aufbauen. Bewusst im Code statt im HTML,
  // damit beide Spielstaende dieselbe Anzeige haben, auch wenn sich das
  // uebrige Markup unterscheidet. Optik kommt aus .stats (wie Game Over).
  buildPauseStats() {
    const panel = this.el.pause ? this.el.pause.querySelector('.panel') : null;
    if (!panel || panel.querySelector('#pause-stats')) return;
    const box = document.createElement('div');
    box.id = 'pause-stats';
    box.className = 'stats';
    const row = (label, id, unit) => {
      const div = document.createElement('div');
      div.appendChild(document.createTextNode(label + ' '));
      const span = document.createElement('span');
      span.id = id;
      span.textContent = '0';
      div.appendChild(span);
      if (unit) div.appendChild(document.createTextNode(' ' + unit));
      box.appendChild(div);
    };
    row('Distanz', 'pause-distance', 'm');
    row('Punkte', 'pause-score', '');
    row('Zone', 'pause-zone', '');
    row('Max. Tempo', 'pause-maxspeed', 'km/h');
    panel.insertBefore(box, panel.querySelector('button'));
    this.el.pauseDistance = document.getElementById('pause-distance');
    this.el.pauseScore = document.getElementById('pause-score');
    this.el.pauseZone = document.getElementById('pause-zone');
    this.el.pauseMaxspeed = document.getElementById('pause-maxspeed');
  }

  showPauseStats(stats) {
    const n = (v) => Math.floor(Number(v) || 0).toLocaleString('de-DE');
    if (this.el.pauseDistance) this.el.pauseDistance.textContent = n(stats.distance);
    if (this.el.pauseScore) this.el.pauseScore.textContent = n(stats.score);
    if (this.el.pauseZone) this.el.pauseZone.textContent = String(stats.zone || 1);
    if (this.el.pauseMaxspeed) this.el.pauseMaxspeed.textContent = String(Math.round(Number(stats.maxSpeedKmh) || 0));
  }

  show(state) {
    this.el.hud.classList.toggle('hidden', state === 'menu' || state === 'gameover');
    this.el.menu.classList.toggle('hidden', state !== 'menu');
    this.el.pause.classList.toggle('hidden', state !== 'paused');
    this.el.gameover.classList.toggle('hidden', state !== 'gameover');
    if (this.el.touch) this.el.touch.classList.toggle('hidden', !(this.isTouch && state === 'playing'));
    document.body.classList.toggle('playing', state === 'playing');
  }

  setHighscore(v) {
    if (this.el.menuHighscore) this.el.menuHighscore.textContent = Math.floor(v).toLocaleString('de-DE');
  }

  renderScores(scores, target) {
    const list = target === 'go' ? this.el.goScores : this.el.menuScores;
    if (!list) return;
    list.innerHTML = '';
    if (!scores || scores.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Noch keine Rennen – setz den ersten Rekord!';
      list.appendChild(li);
      return;
    }
    scores.forEach((s, i) => {
      const li = document.createElement('li');
      if (i === 0) li.className = 'top1';
      const label = document.createElement('span');
      // Der Wert ist der Punktestand (Distanz x Kombo), keine Meter.
      label.textContent = Math.floor(s).toLocaleString('de-DE') + ' Pkt.';
      li.appendChild(label);
      list.appendChild(li);
    });
  }

  badge(name, on) {
    const el = name === 'shield' ? this.el.shieldBadge : this.el.magnetBadge;
    if (!el) return;
    el.classList.toggle('on', !!on);
    if (name === 'magnet' && !on && this.el.magnetTime) this.el.magnetTime.textContent = '0';
  }

  fx(text, cls) {
    const el = this.el.fxText;
    if (!el) return;
    el.textContent = text;
    el.className = 'show' + (cls ? ' ' + cls : '');
    clearTimeout(this._fxTimer);
    this._fxTimer = setTimeout(() => { el.className = ''; }, 1250);
  }

  showZone(zone) {
    const el = this.el.zoneBanner;
    if (!el) return;
    el.textContent = 'ZONE ' + zone;
    el.className = 'show';
    clearTimeout(this._zoneTimer);
    this._zoneTimer = setTimeout(() => { el.className = ''; }, 2400);
  }

  flash(kind) {
    const el = this.el.flash;
    if (!el) return;
    el.className = kind || '';
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => { el.className = ''; }, 450);
  }

  tickFps() {
    this.frame++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.fpsValue = Math.round((this.frame * 1000) / (now - this.lastFpsTime));
      this.frame = 0;
      this.lastFpsTime = now;
    }
    if (this.el.fps) this.el.fps.textContent = this.fpsValue;
  }

  update({ speedKmh, distance, boost, combo, multiplier, zone, magnetTime, gear, quality }) {
    if (this.el.speed) this.el.speed.textContent = Math.round(speedKmh);
    if (this.el.distance) this.el.distance.textContent = Math.floor(distance).toLocaleString('de-DE');
    if (this.el.combo) {
      this.el.combo.textContent = 'x' + multiplier.toFixed(1);
      this.el.combo.classList.toggle('combo-hot', combo >= 5);
    }
    if (this.el.boostFill) this.el.boostFill.style.width = Math.max(0, Math.min(100, boost)) + '%';
    if (this.el.boostBar) this.el.boostBar.setAttribute('aria-valuenow', String(Math.round(boost)));
    if (this.el.zone) this.el.zone.textContent = 'Zone ' + zone;
    if (magnetTime !== undefined && this.el.magnetTime) {
      this.el.magnetTime.textContent = Math.ceil(magnetTime);
    }
    if (quality && this.el.quality) this.el.quality.textContent = quality;
    this.tickFps();
  }

  showGameOver(stats) {
    if (this.el.goDistance) this.el.goDistance.textContent = Math.floor(stats.distance).toLocaleString('de-DE');
    if (this.el.goHighscore) this.el.goHighscore.textContent = Math.floor(stats.highscore).toLocaleString('de-DE');
    if (this.el.goMaxspeed) this.el.goMaxspeed.textContent = Math.round(stats.maxSpeedKmh);
    if (this.el.goPickups) this.el.goPickups.textContent = stats.pickups;
    const rankEl = this.el.goRank;
    if (rankEl) {
      if (stats.record) {
        rankEl.textContent = '★ NEUER REKORD ★';
        rankEl.className = 'go-rank record';
      } else if (typeof stats.rank === 'number' && stats.rank >= 0) {
        rankEl.textContent = 'RANG #' + (stats.rank + 1) + ' DER BESTENLISTE';
        rankEl.className = 'go-rank';
      } else {
        rankEl.textContent = '';
        rankEl.className = 'go-rank';
      }
    }
    this.renderScores(stats.scores, 'go');
  }
}
