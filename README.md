# NEON VELOCITY 3D

Cyberpunk-Neon-Rennspiel in einer futuristischen Stadt bei Nacht – gebaut mit Three.js als
reine ES-Module ohne Build-Schritte. Läuft direkt im Browser über einen statischen Server.

## Features

- Prozedurale Neon-Skyline mit Fenster-Gittern, Schildern und Dachlichtern
- Reflektierende Fahrbahn, Neon-Randstreifen, dynamische Zonen-Beleuchtung
- Partikel-Abgas und Boost-Spuren, Drift-Smoke
- Geschwindigkeitsabhängige Kamera: FOV-Zoom, Kamera-Shake, dynamische Sitzposition
- Steuerung: WASD / Pfeiltasten, Leertaste Nitro, S Bremse, P Pause
- Touch-Steuerung für Mobilgeräte (Links / Rechts / Boost)
- Drift-Physik, Kollisionserkennung (Drohnen, Fahrbahnrand)
- 3 Zonen mit steigendem Tempo und Hindernisdichte
- 3 Schwierigkeitsstufen im Startmenü
- Energie-Pickups, Kombo-Multiplikator, lokaler Highscore (localStorage)
- Prozeduraler Web-Audio-Synth: drehzahlabhängiger Motor, Boost-Whoosh,
  Kollisions-Knall, Pickup-Chime, Stummschaltung

## Starten

ES-Module benötigen einen HTTP-Server (nicht per `file://` öffnen):

```bash
# Variante 1 – Python
python3 -m http.server 8000

# Variante 2 – Node
npx serve
