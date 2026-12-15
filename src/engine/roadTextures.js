import * as THREE from 'three';

// Texturen fuer Fahrbahn und Umgebung. Alles prozedural auf Canvas erzeugt,
// damit keine externen Assets geladen werden muessen.

export function makeAsphaltTexture(wet) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = wet ? '#14161c' : '#2a2d33';
  g.fillRect(0, 0, 256, 256);
  // grobe Koernung
  for (let i = 0; i < 5200; i++) {
    const v = Math.random();
    const a = 0.05 + v * 0.16;
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
    const s = Math.random() < 0.85 ? 1 : 2;
    g.fillRect(Math.floor(Math.random() * 256), Math.floor(Math.random() * 256), s, s);
  }
  // feine Risse und Flickstellen
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = 0.8;
    g.beginPath();
    let x = Math.random() * 256;
    let y = Math.random() * 256;
    g.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += (Math.random() - 0.5) * 34;
      y += (Math.random() - 0.5) * 34;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // Reifenspuren (zwei dunkle Streifen laengs)
  g.fillStyle = 'rgba(0,0,0,0.10)';
  g.fillRect(52, 0, 26, 256);
  g.fillRect(176, 0, 26, 256);
  // Pfuetzen (nur nass)
  if (wet) {
    for (let i = 0; i < 9; i++) {
      const px = Math.random() * 256;
      const py = Math.random() * 256;
      const r = 12 + Math.random() * 30;
      const grd = g.createRadialGradient(px, py, 2, px, py, r);
      grd.addColorStop(0, 'rgba(150,190,230,0.22)');
      grd.addColorStop(1, 'rgba(150,190,230,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.ellipse(px, py, r, r * 0.6, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a8f96';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.03 + Math.random() * 0.08).toFixed(3) + ')';
    g.fillRect(Math.floor(Math.random() * 128), Math.floor(Math.random() * 128), 2, 2);
  }
  // Plattenfugen
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 1.5;
  for (let i = 0; i <= 128; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Fensterfront fuer Gebaeude. mode: 'night' | 'day'. shop = Schaufenster im Erdgeschoss.
export function makeFacadeTexture(mode, variant) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  const night = mode === 'night';
  const base = night ? ['#0a0b18', '#0d1020', '#0b1226'][variant % 3] : ['#7d8896', '#8a9099', '#747f8d'][variant % 3];
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 256);
  // Fassadenraster
  const cols = 6;
  const rows = 12;
  const cw = 128 / cols;
  const rh = 256 / rows;
  const winCols = night
    ? ['#9fe8ff', '#ffd27a', '#ffb3e6', '#a4ffb8', '#c9b8ff']
    : ['#20262f', '#2a313b', '#1b2028'];
  for (let r = 0; r < rows; r++) {
    for (let cI = 0; cI < cols; cI++) {
      const x = cI * cw + cw * 0.16;
      const y = r * rh + rh * 0.18;
      const w = cw * 0.68;
      const h = rh * 0.58;
      // Erdgeschoss: Schaufenster (breiter, heller)
      if (r === rows - 1) {
        g.fillStyle = night ? 'rgba(255,226,170,0.85)' : 'rgba(190,215,235,0.9)';
        g.fillRect(cI * cw + 2, r * rh + 3, cw - 4, rh - 6);
        g.fillStyle = night ? 'rgba(40,25,8,0.55)' : 'rgba(60,70,84,0.45)';
        g.fillRect(cI * cw + 2, r * rh + rh * 0.62, cw - 4, 2);
        continue;
      }
      if (night) {
        const on = Math.random() < 0.6;
        g.fillStyle = on ? winCols[Math.floor(Math.random() * winCols.length)] : '#07080f';
        g.globalAlpha = on ? 0.5 + Math.random() * 0.5 : 1;
        g.fillRect(x, y, w, h);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = winCols[Math.floor(Math.random() * winCols.length)];
        g.fillRect(x, y, w, h);
        if (Math.random() < 0.2) {
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.fillRect(x, y, w, h * 0.35);
        }
      }
    }
  }
  // Simslinien
  g.fillStyle = night ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
  for (let r = 0; r <= rows; r++) g.fillRect(0, r * rh - 1, 128, 2);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeRoadSignTexture(text, kind) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  if (kind === 'speed') {
    g.fillStyle = '#f4f6f8';
    g.beginPath(); g.arc(128, 64, 54, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d11a2a';
    g.lineWidth = 12;
    g.beginPath(); g.arc(128, 64, 48, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#111';
    g.font = '900 54px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 68);
  } else if (kind === 'chevron') {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = '#f2b600';
    g.beginPath(); g.moveTo(10, 64); g.lineTo(150, 8); g.lineTo(150, 120); g.closePath(); g.fill();
    g.fillStyle = '#111';
    g.beginPath(); g.moveTo(52, 64); g.lineTo(150, 24); g.lineTo(150, 104); g.closePath(); g.fill();
  } else if (kind === 'tunnel') {
    g.fillStyle = '#1b5fb8';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#ffffff';
    g.font = '700 40px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text || 'TUNNEL', 128, 66);
  } else {
    g.fillStyle = '#0e5a2f';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#ffffff';
    g.font = '700 36px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text || 'AUSFAHRT', 128, 66);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeWaterTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#071522';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = 'rgba(120,190,240,' + (0.02 + Math.random() * 0.07).toFixed(3) + ')';
    g.fillRect(Math.random() * 128, Math.random() * 128, 8 + Math.random() * 22, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
