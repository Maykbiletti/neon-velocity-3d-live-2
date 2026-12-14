# NEON VELOCITY 3D

Cyberpunk-Neon-Rennspiel in einer futuristischen Stadt bei Nacht – gebaut mit Three.js als
reine ES-Module ohne Build-Schritte. Läuft direkt im Browser über einen statischen Server.

## Features

**Grafik & Atmosphäre**
- Prozedurale Neon-Skyline: beleuchtete Fenster-Texturen, Neon-Schilder, Hologramm-Panels,
  blinkende Dachbaken, Antennen
- Bloom-Postprocessing (UnrealBloom) für echten Neon-Glow
- Reflektierende Fahrbahn mit Asphalt-Textur, pulsierende Neon-Randstreifen und Leuchtbaken
- Sternenhimmel, dynamische Zonen-Beleuchtung (Cyan → Magenta → Orange)
- Partikel-Abgas und Boost-Spuren mit Farbwechsel, Drift-Smoke
- Geschwindigkeitsabhängige Kamera: FOV-Zoom, Kamera-Shake, dynamische Sitzposition
- Vollbild-FX: Vignette, Speedlines, Kollisions-Flash, FX-Texte, Zone-Banner

**Gameplay**
- Steuerung: WASD / Pfeiltasten, Leertaste Nitro, S Bremse, P Pause
- Touch-Steuerung für Mobilgeräte (Links / Rechts / Boost)
- Drift-Physik mit Grip-Verlust und Fahrzeugneigung
- 3 Zonen mit steigendem Tempo, Hindernisdichte und eigener Farbwelt
- 3 Schwierigkeitsstufen im Startmenü
- Hindernis-Drohnen (stationär, Paare, seitlich wandernd)
- Energie-Pickups, Schild- und Magnet-Powerups
- Near-Miss-System: knapp an Drohnen vorbeirasen füllt die Kombo
- Kombo-Multiplikator, Top-5-Bestenliste und Highscore (localStorage)

**Audio (prozeduraler Web-Audio-Synth)**
- Drehzahlabhängiger Motor (Sägezahn + Sub-Oszillator), Boost-Whoosh
- Kollisions-Knall, Pickup-Chime, Near-Miss-Sweep, Zonen-Fanfare, Powerup-Arpeggio,
  Schildbruch-Sound, Stummschaltung

## Starten

ES-Module benötigen einen HTTP-Server (nicht per `file://` öffnen):

```bash
# Variante 1 – Python
python3 -m http.server 8000

# Variante 2 – Node
npx serve
```

Danach im Browser `http://localhost:8000` öffnen.

## Struktur

```
index.html
styles.css
src/main.js              – Spiel-Lebenszyklus, Eingabe, Score, FX-Layer
src/engine/scene.js      – Renderer, Bloom, Skyline, Partikel, Kamera
src/engine/track.js      – Fahrbahn, Ränder, Markierungen, Baken, Zonen
src/engine/car.js        – Fahrzeug, Drift, Schild, Nitro
src/engine/obstacles.js  – Drohnen, Pickups, Powerups, Near Miss, Kollisionen
src/engine/audio.js      – Web-Audio-Synthie
src/ui/hud.js            – HUD, Menüs, Bestenliste, FX-Overlays
```

## Technik

- Three.js r160 über CDN (Import-Map), keine Build-Tools
- `EffectComposer` + `UnrealBloomPass` aus den drei.js Addons
- InstancedMesh für Randstreifen, Markierungen und Baken
- localStorage für Highscore und Bestenliste
