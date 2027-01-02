// Eingaben: Tastatur, Touch (Wischen + Knoepfe), Gamepad, Neigungssteuerung (DeviceOrientation)
// und Zeiger-Drag fuer die Fahrzeugvorschau im Menue.
// Die Eingaben werden als einfache Flags gehalten, die main.js abfragt.
//
// Touch-Lenken: Der Daumen wischt horizontal ueber den Spielbereich und das
// Auto lenkt proportional zur Auslenkung (kleine Bewegung = sanft, weiter
// Bogen = voller Einschlag). Loslassen zentriert die Lenkung. Solange ein
// Finger wisch-lenkt, ueberstimmt das die Lenk-Knoepfe.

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

    // Wisch-Lenken (analog): aktiver Finger, Ankerposition, Zielwert und
    // geglaetteter Wert. Positiv = links (wie left/right in der Physik).
    this.swipe = { active: false, id: null, startX: 0, target: 0, value: 0 };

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
      this.swipe.active = false;
      this.swipe.target = 0;
      this.swipe.value = 0;
    });
  }

  // Touch: Wischen auf dem Spielbereich lenkt, Knoepfe steuern Nitro/Bremse.
  // Die Lenk-Knoepfe (touch-left/touch-right) bleiben als Fallback fuer Geraete,
  // die kein sauberes Wischen erlauben; ein aktiver Wisch-Finger hat Vorrang.
  bindTouch() {
    const canvas = document.getElementById('game-canvas');
    if (canvas) {
      // Pixel bis zum vollen Einschlag und Totzone gegen Wackler.
      const RANGE = 95;
      const DEAD = 8;
      const down = (e) => {
        // Nur ein Finger lenkt gleichzeitig per Wischen.
        if (this.swipe.active) return;
        this.swipe.active = true;
        this.swipe.id = e.pointerId;
        this.swipe.startX = e.clientX;
        this.swipe.target = 0;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
      };
      const move = (e) => {
        if (!this.swipe.active || e.pointerId !== this.swipe.id) return;
        let dx = e.clientX - this.swipe.startX;
        // Ueber den Vollausschlag hinaus wandert der Anker mit: wer weiter
        // zieht und dann zurueckzieht, bekommt sofort wieder Lenkung statt
        // erst den ganzen Weg zuruecklaufen zu muessen.
        if (dx > RANGE) { this.swipe.startX = e.clientX - RANGE; dx = RANGE; }
        else if (dx < -RANGE) { this.swipe.startX = e.clientX + RANGE; dx = -RANGE; }
        const mag = Math.abs(dx);
        if (mag <= DEAD) { this.swipe.target = 0; return; }
        const v = Math.min(1, (mag - DEAD) / (RANGE - DEAD));
        // Zum Finger hin wischen = in diese Richtung lenken; links ist positiv.
        this.swipe.target = dx < 0 ? v : -v;
      };
      const up = (e) => {
        if (!this.swipe.active || e.pointerId !== this.swipe.id) return;
        this.swipe.active = false;
        this.swipe.target = 0;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) { /* ok */ }
      };
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    // Knoepfe: Nitro/Bremse und optionale Lenk-Knoepfe.
    const bind = (id, key) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const set = (v) => { this.state[key] = v; };
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); set(true); btn.classList.add('pressed'); });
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

  // Liefert die aktuelle Steuerung. Prioritaet: Wischen > Knoepfe/Tastatur >
  // Neigung. steer ist analog: +1 = voll links, -1 = voll rechts.
  read() {
    this.pollGamepad();
    const s = this.state;
    let steer = (s.left ? 1 : 0) - (s.right ? 1 : 0);

    // Wischwert weich nachfuehren: eine Daumenbewegung ist nie ganz ruhig,
    // ohne Glaettung zappelt der Einschlag. Loslassen laeuft gegen 0.
    this.swipe.value += (this.swipe.target - this.swipe.value) * 0.22;
    if (Math.abs(this.swipe.value) < 0.005) this.swipe.value = 0;

    // Wisch-Lenken hat Vorrang vor Knoepfen und Neigung.
    if (this.swipe.active || this.swipe.value !== 0) {
      steer = this.swipe.value;
    } else if (steer === 0 && this.tiltEnabled) {
      // Neigung: tiltValue positiv = rechts
      if (Math.abs(this.tiltValue) > 0.06) {
        steer = -Math.max(-1, Math.min(1, this.tiltValue));
      }
    }

    return {
      left: steer > 0.05,
      right: steer < -0.05,
      steer: Math.max(-1, Math.min(1, steer)),
      forward: s.forward,
      brake: s.brake,
      boost: s.boost,
      handbrake: s.handbrake
    };
  }

  clear() {
    for (const k of Object.keys(this.state)) this.state[k] = false;
    this.swipe.active = false;
    this.swipe.target = 0;
    this.swipe.value = 0;
  }
}
