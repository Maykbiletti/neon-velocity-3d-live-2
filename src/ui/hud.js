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
      goDistance: document.getElementById('go-distance'),
      goHighscore: document.getElementById('go-highscore'),
      goMaxspeed: document.getElementById('go-maxspeed'),
      goPickups: document.getElementById('go-pickups')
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

  update({ speedKmh, distance, boost, combo, multiplier, zone }) {
    this.el.speed.textContent = Math.round(speedKmh);
    this.el.distance.textContent = Math.floor(distance).toLocaleString('de-DE');
    this.el.combo.textContent = 'x' + multiplier.toFixed(1);
    this.el.combo.classList.toggle('combo-hot', combo >= 5);
    this.el.boostFill.style.width = Math.max(0, Math.min(100, boost)) + '%';
    this.el.zone.textContent = 'Zone ' + zone;
    this.tickFps();
  }

  showGameOver(stats) {
    this.el.goDistance.textContent = Math.floor(stats.distance).toLocaleString('de-DE');
    this.el.goHighscore.textContent = Math.floor(stats.highscore).toLocaleString('de-DE');
    this.el.goMaxspeed.textContent = Math.round(stats.maxSpeedKmh);
    this.el.goPickups.textContent = stats.pickups;
  }
}
