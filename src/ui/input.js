// Eingaben: Tastatur, Touch-Knoepfe, Gamepad, Neigungssteuerung (DeviceOrientation)
// und Zeiger-Drag fuer die Fahrzeugvorschau im Menue.
// Die Eingaben werden als einfache Flags gehalten, die main.js abfragt.

export class Input {
  constructor() {
    this.state = { left: false, right: false, forward: false, brake: false, boost: false, handbrake: false };
    this.tiltEnabled = false;
    this.tiltValue = 0;         // -1 (links) .. +1 (rechts)
    this.tiltCalibrated = false;
    this.tiltZero = 0;
    this.tiltSupported = typeof window.DeviceOrientationEvent !== 'undefined';
    this.drag = { active: false, lastX: 0, delta: 0 };
    this.onAction = null;       // Rueckruf fuer Pause/Enter/Kamera

    // Gamepad-Zustand
    this.gamepad = null;
    this.gpButtons = {};        // letzte Tastenwerte fuer Flanken-Erkennung
    this.gpId = null;

    this.bindKeyboard();
    this.bindTouch();
    this.bindGamepad();
    this.bindTilt();
  }

  bindKeyboard() {
    const KEYMAP = {
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      Space: 'boost',
      ArrowUp: 'forward', KeyW: 'forward',
      ArrowDown: 'brake', KeyS: 'brake',
      ShiftLeft: 'handbrake', ShiftRight: 'handbrake'
    };
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') e.preventDefault();
      if (KEYMAP[e.code]) {
        this.state[KEYMAP[e.code]] = true;
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.onAction) this.onAction('pause');
      }
      if (e.code === 'Enter') {
        if (this.onAction) this.onAction('enter');
      }
      if (e.code === 'KeyC') {
        if (this.onAction) this.onAction('camera');
      }
      if (e.code === 'KeyM') {
        if (this.onAction) this.onAction('mute');
      }
    });
    window.addEventListener('keyup', (e) => {
      if (KEYMAP[e.code]) this.state[KEYMAP[e.code]] = false;
    });
    window.addEventListener('blur', () => {
      for (const k of Object.keys(this.state)) this.state[k] = false;
    });
  }

  bindTouch() {
    const bind = (id, key) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const set = (v) => { this.state[key] = v; };
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); btn.classList.add('pressed'); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
        btn.addEventListener(ev, () => { set(false); btn.classList.remove('pressed'); });
      });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bind('touch-left', 'left');
    bind('touch-right', 'right');
    bind('touch-nitro', 'boost');
    bind('touch-brake', 'brake');
  }

  // Gamepad: analoger Stick zum Lenken, Trigger fuer Nitro/Bremse,
  // A = Boost/Bestaetigen, B = Handbremse, Start = Pause, Select = Stummschalten.
  bindGamepad() {
    if (!navigator.getGamepads) return;
    window.addEventListener('gamepadconnected', (e) => {
      this.gpId = e.gamepad && e.gamepad.id;
      this.gamepad = null;
      this.gpButtons = {};
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gpId = null;
      this.gamepad = null;
      this.gpButtons = {};
      for (const k of ['left', 'right', 'boost', 'brake', 'handbrake']) this.state[k] = false;
    });
  }

  // Pro Frame: aktuellen Controller abfragen und Eingaben ableiten.
  pollGamepad() {
    if (!this.gpId && this.gamepad) this.gamepad = null;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    // Bevorzugt den zuletzt verbundenen Controller weiterverwenden.
    let gp = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && (this.gpId === null || p.id === this.gpId)) { gp = p; break; }
    }
    if (!gp) {
      if (this.gamepad) {
        for (const k of ['left', 'right', 'boost', 'brake', 'handbrake']) this.state[k] = false;
        this.gamepad = null;
      }
      return;
    }
    this.gamepad = gp;
    if (!gp.axes || gp.axes.length < 2) return;

    // Lenkung: linker Stick (Achse 0). Totes Band 0.25.
    const steer = gp.axes[0];
    const dead = 0.25;
    this.state.left = steer < -dead;
    this.state.right = steer > dead;

    // Trigger und Tasten. Standard-Mapping (buttonIndex):
    // 0 A, 1 B, 2 X, 3 Y, 6 LT, 7 RT, 8 Select, 9 Start.
    const button = (i) => (gp.buttons && gp.buttons[i] ? gp.buttons[i].pressed : false);
    this.state.boost = button(7) || button(0);      // RT oder A = Nitro
    this.state.brake = button(6) || button(2);      // LT oder X = Bremse
    this.state.handbrake = button(1);               // B = Handbremse

    // Aktionen nur auf Tastenflanke ausloesen (nicht jedes Frame).
    const actions = [
      { idx: 9, action: 'pause' },                  // Start = Pause
      { idx: 8, action: 'mute' },                   // Select = Stummschalten
      { idx: 0, action: 'enter' },                  // A = Bestaetigen/Start
      { idx: 3, action: 'camera' }                  // Y = Kamera
    ];
    for (const { idx, action } of actions) {
      const now = button(idx);
      const prev = this.gpButtons[idx];
      this.gpButtons[idx] = now;
      if (now && !prev && this.onAction) this.onAction(action);
    }
  }

  // Neigungssteuerung: Geraeteausrichtung quer (beta) oder hochkant (gamma)
  bindTilt() {
    this.tiltHandler = (e) => {
      if (!this.tiltEnabled) return;
      const angle = Math.abs(window.orientation || 0) === 90
        ? (e.beta || 0) * Math.sign(window.orientation || 1)
        : (e.gamma || 0);
      if (!this.tiltCalibrated) {
        this.tiltZero = angle;
        this.tiltCalibrated = true;
      }
      const raw = (angle - this.tiltZero) / 26;           // ±26 Grad = voller Einschlag
      const dead = 0.06;
      let v = Math.max(-1, Math.min(1, raw));
      if (Math.abs(v) < dead) v = 0;
      else v = Math.sign(v) * (Math.abs(v) - dead) / (1 - dead);
      this.tiltValue += (v - this.tiltValue) * 0.18;
    };
  }

  setTilt(enabled) {
    if (enabled && !this.tiltSupported) return false;
    this.tiltEnabled = !!enabled;
    this.tiltCalibrated = false;
    this.tiltValue = 0;
    if (this.tiltEnabled) {
      const attach = () => {
        window.addEventListener('deviceorientation', this.tiltHandler);
      };
      if (typeof window.DeviceOrientationEvent !== 'undefined' &&
          typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        window.DeviceOrientationEvent.requestPermission().then((res) => {
          if (res === 'granted') attach();
          else this.tiltEnabled = false;
        }).catch(() => { this.tiltEnabled = false; });
      } else {
        attach();
      }
    } else {
      window.removeEventListener('deviceorientation', this.tiltHandler);
    }
    return this.tiltEnabled;
  }

  // Menue-Vorschau: horizontales Ziehen dreht das Fahrzeug
  attachPreview(element) {
    if (!element) return;
    element.addEventListener('pointerdown', (e) => {
      this.drag.active = true;
      this.drag.lastX = e.clientX;
      element.setPointerCapture(e.pointerId);
    });
    element.addEventListener('pointermove', (e) => {
      if (!this.drag.active) return;
      this.drag.delta += (e.clientX - this.drag.lastX) * 0.012;
      this.drag.lastX = e.clientX;
    });
    const end = () => { this.drag.active = false; };
    element.addEventListener('pointerup', end);
    element.addEventListener('pointercancel', end);
  }

  // Liefert die aktuelle Steuerung (Neigung ersetzt Links/Rechts, falls aktiv)
  read() {
    this.pollGamepad();
    const s = this.state;
    let left = s.left;
    let right = s.right;
    if (this.tiltEnabled && !left && !right) {
      if (this.tiltValue < -0.12) left = true;
      else if (this.tiltValue > 0.12) right = true;
    }
    return {
      left, right,
      forward: s.forward,
      brake: s.brake,
      boost: s.boost,
      handbrake: s.handbrake
    };
  }

  clear() {
    for (const k of Object.keys(this.state)) this.state[k] = false;
  }
}
