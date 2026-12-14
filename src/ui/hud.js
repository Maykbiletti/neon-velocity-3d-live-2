export class HUD {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      speed: document.getElementById('hud-speed'),
      distance: document.getElementById('hud-distance'),
      combo: document.getElementById('hud-combo'),
      fps: document.getElementById('hud-fps'),
      zone: document.getElementById('hud-zone'),
      boostFill: document.getElementById('boost-fill'),
      menu: document.getElementById('menu'),
      pause: document.getElementById('pause'),
      gameover: document.getElementById('gameover'),
      touch: document.getElementById('touch-controls'),
      menuHighscore: document.getElementById('menu-highscore'),
      menuScores: document.getElementById('menu-scores'),
      goScores: document.getElementById('go-scores'),
      goRank: document.getElementById('go-rank'),
      goDistance: document.getElementById('go-distance'),
      goHighscore: document.getElementById('go-highscore'),
      goMaxspeed: document.getElementById('go-maxspeed'),
      goPickups: document.getElementById('go-pickups'),
      shieldBadge: document.getElementById('hud-shield'),
      magnetBadge: document.getElementById('hud-magnet'),
      magnetTime: document.getElementById('hud-magnet-time'),
      flash: document.getElementById('flash'),
      fxText: document.getElementById('fx-text'),
      zoneBanner: document.getElementById('zone-banner')
    };

    this.isTouch = window.matchMedia('(pointer: coarse)').matches;
    this.frame = 0;
    this.lastFpsTime = performance.now();
    this.fpsValue = 60;
  }

  show(state) {
    this.el.hud.classList.toggle('hidden', state === 'menu' || state === 'gameover');
    this.el.menu.classList.toggle('hidden', state !== 'menu');
    this.el.pause.classList.toggle('hidden', state !== 'paused');
    this.el.gameover.classList.toggle('hidden', state !== 'gameover');
    if (this.isTouch) this.el.touch.classList.toggle('hidden', state !== 'playing');
  }

  setHighscore(v) {
    this.el.menuHighscore.textContent = Math.floor(v).toLocaleString('de-DE');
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
      label.textContent = Math.floor(s).toLocaleString('de-DE') + ' m';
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
    el.className = kind ? kind : '';
    // Animation neu starten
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
    this.el.fps.textContent = this.fpsValue;
  }

  update({ speedKmh, distance, boost, combo, multiplier, zone, magnetTime }) {
    this.el.speed.textContent = Math.round(speedKmh);
    this.el.distance.textContent = Math.floor(distance).toLocaleString('de-DE');
    this.el.combo.textContent = 'x' + multiplier.toFixed(1);
    this.el.combo.classList.toggle('combo-hot', combo >= 5);
    this.el.boostFill.style.width = Math.max(0, Math.min(100, boost)) + '%';
    this.el.zone.textContent = 'Zone ' + zone;
    if (magnetTime !== undefined && this.el.magnetTime) {
      this.el.magnetTime.textContent = Math.ceil(magnetTime);
    }
    this.tickFps();
  }

  showGameOver(stats) {
    this.el.goDistance.textContent = Math.floor(stats.distance).toLocaleString('de-DE');
    this.el.goHighscore.textContent = Math.floor(stats.highscore).toLocaleString('de-DE');
    this.el.goMaxspeed.textContent = Math.round(stats.maxSpeedKmh);
    this.el.goPickups.textContent = stats.pickups;

    const rankEl = this.el.goRank;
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

    this.renderScores(stats.scores, 'go');
  }
}
