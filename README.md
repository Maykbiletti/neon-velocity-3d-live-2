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
- Steuerung: WASD / Pfeiltasten, Leertaste Nitro, S Bremse, Umschalt Handbremse,
  P Pause, C Kamera, M Ton
- Touch-Steuerung für Mobilgeräte (Links / Rechts / Bremse / Boost)
- Neigungssteuerung für Mobilgeräte (im Menü zuschaltbar)
- Drei Fahrzeuge mit eigenen Fahrparametern: Phantom GT (Allrounder, RWD),
  Viper S (leicht, hecklastig, driftfreudig), Titan GT (schwer, AWD)
- Sechs Lackierungen, Fahrzeugvorschau in 3D im Menü
- Fahrmodell: geschwindigkeitsabhängiger Lenkwinkel, Fliehkraft, Reifenkennlinie
  mit Schräglaufwinkel, Lastverlagerung, Gegenlenken, Handbremse, Drift
- Verkehr mit eigenen Tempi, vorausschauendem Bremsen, Spurwechsel mit Blinker,
  Bremslichtern und Gegenverkehr
- Hindernisse: Drohnen (stationär, Paare, wandernd, verfolgend), Sperren, Pendel,
  Laser-Gates, Glatteis, Pickups, Schild- und Magnet-Powerups
- Strecke: Steigungen, Gefälle, Kurven von Sweeper bis Schikane, Tunnel, Brücken,
  Stadtviertel, Fußgänger
- Tageszeit (Wechsel/Tag/Nacht) und Wetter (Sonne/Regen/Nebel), Grafikqualität
  automatisch oder fest
- 3 Zonen mit steigendem Tempo, Hindernisdichte und eigener Farbwelt
- 3 Schwierigkeitsstufen im Startmenü
- Near-Miss-System, Kombo-Multiplikator, Top-5-Bestenliste und Highscore (localStorage)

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

## Prüfen

```bash
node tools/browsertest.cjs http://127.0.0.1:8931/index.html _shots
```

Der Test fährt die Seite in echtem WebGL (Desktop 1440x900, Mobil 390x844 hoch und
844x390 quer), misst Beschleunigung, Bremsweg, Lenkung, Verkehr, Pause und Game Over,
prüft HUD-Überlappungen und legt Screenshots plus `results.json` in `_shots/` ab.

## Struktur

```
index.html
styles.css
src/main.js                  – Einstiegspunkt
src/flow.js                  – Spielablauf, Menü, Pause, Game Over, Hauptschleife
src/gameSettings.js          – Einstellungen, Highscore, Bestenliste (localStorage)
src/engine/road.js           – unendliche Strecke: Kurven, Steigungen, Tunnel/Brücke-Flags
src/engine/physics.js        – Fahrradmodell mit nichtlinearen Reifenkräften, ESC, Drift
src/engine/vehicleSpecs.js   – Phantom/Viper/Titan mit eigenen Fahrparametern, Lacke
src/engine/car.js            – Fahrzeug: Physik + 3D-Modell, Räder, Lichter
src/engine/carModel.js       – Karosserieprofile, Glas, Leuchten
src/engine/track.js          – Fahrbahn, Leitplanken, Markierungen, Nässe/Tag-Nacht
src/engine/world.js          – Gebäude, Laternen, Bäume, Schilder
src/engine/worldProps.js     – Tunnel, Brücke, Wasser, Fußgänger
src/engine/traffic.js        – Verkehr: eigene Tempi, Bremsen, Spurwechsel, Gegenverkehr
src/engine/trafficCar.js     – Verkehrsfahrzeug mit Blinkern und Bremslichtern
src/engine/obstacles.js      – Drohnen, Sperren, Pendel, Laser, Pickups, Glatteis
src/engine/camera.js         – Verfolgerkamera mit Federung, Kurvenneigung, FOV
src/engine/scene.js          – Renderer, Bloom, Lichter, Kamera, Qualitätsregelung
src/engine/quality.js        – vier Grafikstufen, automatische Nachregelung
src/engine/sky.js            – Himmel, Wolken, Lichtwerte Tag/Nacht, Wetter
src/engine/particles.js      – Abgas, Reifenrauch, Gischt, Regen
src/engine/roadTextures.js   – prozedurale Texturen (Asphalt, Fassaden, Schilder)
src/engine/env.js            – Umgebungsreflexionen
src/engine/obstacleModels.js – Meshes der Hindernisse
src/ui/hud.js                – HUD, Badges, FX-Overlays
src/ui/menu.js               – Startmenü
src/ui/preview.js            – 3D-Fahrzeugvorschau im Menü
src/ui/input.js              – Tastatur, Touch, Neigungssteuerung
src/ui/speedlines.js         – Speedlines-Canvas
tools/browsertest.cjs        – Browser-Abnahme (Playwright)
```

## Technik

- Three.js r160 über CDN (Import-Map), keine Build-Tools
- `EffectComposer` + `UnrealBloomPass` aus den three.js-Addons
- Physik und Darstellung getrennt: feste Simulationsschritte (1/60 s), die
  Bildrate bestimmt nur die Optik
- InstancedMesh für Fahrbahn, Leitplanken, Gebäude, Laternen, Bäume, Fußgänger
- localStorage für Einstellungen, Highscore und Bestenliste
