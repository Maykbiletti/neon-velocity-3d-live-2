import { GameScene } from './engine/scene.js';
import { Car } from './engine/car.js';
import { GameFlow } from './flow.js';
import { HUD } from './ui/hud.js';

// Einstiegspunkt: baut Szene, Fahrzeug und Spielablauf und startet das Menue.
// Die Spiellogik liegt in flow.js, damit jede Datei ueberschaubar bleibt.

function boot() {
  const hud = new HUD();
  const panel = document.getElementById('menu');
  let scene3d;
  try {
    scene3d = new GameScene(document.getElementById('game-canvas'));
  } catch (err) {
    const box = document.querySelector('#menu .panel');
    if (box) {
      box.innerHTML = '<h2>WebGL nicht verfügbar</h2><p class="tagline">NEON VELOCITY 3D benötigt einen Browser mit WebGL-Unterstützung.</p>';
    }
    if (panel) panel.classList.remove('hidden');
    if (hud.el.hud) hud.el.hud.classList.add('hidden');
    return;
  }
  const car = new Car(scene3d.scene, 'phantom', 'blue');
  const flow = new GameFlow(scene3d, car, hud);
  flow.init();
  window.__game = { scene3d, car, flow };
}

boot();
