import * as THREE from 'three';

// Umgebungskarte fuer Reflexionen (Lack, nasser Asphalt, Glas).
// Wird als Equirectangular-Textur erzeugt und per PMREM in eine Cube-Map
// gewandelt. Zwei Fassungen: Nacht (Neon-Stadt) und Tag (blauer Himmel).

export function makeCityEnvTexture(isDay) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  if (isDay) {
    grad.addColorStop(0, '#3d7ad0');
    grad.addColorStop(0.45, '#9fc8ec');
    grad.addColorStop(0.72, '#d8ecfa');
    grad.addColorStop(1, '#8a94a0');
  } else {
    grad.addColorStop(0, '#02030a');
    grad.addColorStop(0.5, '#080a1c');
    grad.addColorStop(0.78, '#161034');
    grad.addColorStop(1, '#241248');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);

  const horizon = 300;
  // Skyline am Horizont (dunkle Silhouetten mit Fensterpunkten)
  for (let x = 0; x < 1024; x += 22) {
    const h = 30 + Math.random() * 150;
    const bw = 16 + Math.random() * 14;
    g.fillStyle = isDay ? '#55657f' : '#0a0818';
    g.fillRect(x, horizon - h, bw, h);
    if (!isDay) {
      for (let wy = 0; wy < h - 8; wy += 9) {
        for (let wx = 0; wx < bw - 4; wx += 7) {
          if (Math.random() < 0.26) {
            g.fillStyle = ['#ffd27a', '#9fe8ff', '#ffb3e6', '#a4ffb8'][(Math.random() * 4) | 0];
            g.globalAlpha = 0.35 + Math.random() * 0.6;
            g.fillRect(x + 2 + wx, horizon - h + 3 + wy, 3, 4);
            g.globalAlpha = 1;
          }
        }
      }
    }
  }
  // Bodenbereich (dunkler, mit Neon-Spuren nachts)
  const gg = g.createLinearGradient(0, horizon, 0, 512);
  gg.addColorStop(0, isDay ? '#48525f' : '#060410');
  gg.addColorStop(1, isDay ? '#2f3742' : '#020106');
  g.fillStyle = gg;
  g.fillRect(0, horizon, 1024, 512 - horizon);
  if (!isDay) {
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * 1024;
      const y = horizon + 6 + Math.random() * 160;
      const w = 10 + Math.random() * 46;
      const col = Math.random() < 0.5 ? 'rgba(0,240,255,' : 'rgba(255,46,196,';
      g.fillStyle = col + (0.08 + Math.random() * 0.12).toFixed(3) + ')';
      g.fillRect(x, y, w, 1.5 + Math.random() * 1.5);
    }
  }
  // Zwei helle Lichtquellen hoch am Himmel (geben dem Lack Glanzkanten)
  if (isDay) {
    const s = g.createRadialGradient(300, 90, 4, 300, 90, 90);
    s.addColorStop(0, 'rgba(255,255,240,1)');
    s.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 600, 260);
  } else {
    for (const [x, col] of [[260, '0,240,255'], [700, '255,46,196']]) {
      const s = g.createRadialGradient(x, 210, 4, x, 210, 130);
      s.addColorStop(0, 'rgba(' + col + ',0.55)');
      s.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = s;
      g.fillRect(x - 140, 70, 280, 300);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
