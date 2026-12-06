# Quick Draw

Eine Bildbearbeitungs- und Textur-App für Desktop und Browser. Gedacht als schneller Ersatz für überladene Photoshop-Workflows, angelehnt an den Aufbau von Paint.NET – mit Ebenen, Verlauf, Radial-Menü auf Rechtsklick und ein paar Spezialwerkzeugen für Texturarbeit.

Läuft wahlweise im Browser, als Electron-App oder als schlanker Tauri-v2-Build unter Windows.

![Projekt-Screenshot](screenshot.png)

---

## Was drin ist

**Werkzeuge**
- **Auswahl:** Box, Kreis/Ellipse und Freihand-Polygon. Mit gedrückter `Shift`-Taste lässt sich aus einer aktiven Auswahl gezielt wieder etwas herausschneiden; `Strg` fügt hinzu, `Alt` bildet die Schnittmenge.
- **Verschieben / Skalieren / Drehen:** Direkt auf der aktiven Auswahl oder Ebene, inklusive Seitenverhältnis-Sperre (`Shift`). Als Resampling stehen u. a. Lanczos-3 + CAS-Schärfung gegen Matsch beim Verkleinern bereit.
- **Pinsel & Radierer:** Härte, Abstand, Deckkraft, Pinselformen (Rund, Quadrat, Kalligrafie, Sprühdose) und Umschaltung zwischen weich und pixelgenau.
- **Fülleimer & Zauberstab:** Toleranz-Regler, zusammenhängend oder global über das ganze Bild (`Shift`). Der Zauberstab misst farbtreu über YCbCr-Chrominanz und kann wahlweise nur die aktive Ebene oder alle sichtbaren Ebenen abtasten.
- **Text, Linie & Formen:** Mit Ausrichtung, Pfeilspitzen, Kurven und Kontur/Füllung.
- **3D-Verformung & 3D-Ankleben:** Vier-Punkt-Homographie (wie „Perspektivisch verzerren“), um Bildteile oder Zwischenablage-Inhalte direkt in eine Auswahl einzupassen.
- **Weichzeichner-Pinsel & Umfärben:** Lokales Nachbearbeiten mit Zielcolor-Toleranz (`Alt` nimmt Zielfarbe auf).

**Filter & Texturarbeit**
- **Anime & Textur-Cartoon Studio:** Kantenerhaltender Bilateral-Filter + Integral-Kuwahara + HSV-Cel-Banding + XDoG-Outlines, um Fotos oder realistische Oberflächen sauber zu stilisieren statt nur zu verpixeln.
- **True Seamless Texture Editor:** Entfernt ungleichmäßige Beleuchtung über periodische Helligkeitsnormierung, verschiebt die Kanten ins Zentrum und schneidet Übergänge per Efros-Freeman Minimum-Error-Cut bzw. Multi-Band-Pyramide. Mit 2×2- und 3×3-Kachelvorschau.
- **Standard-Filter & Anpassungen:** Helligkeit/Kontrast, Farbton/Sättigung, RGB-Balance, Schärfen, Gauß- & Bewegungsunschärfe, Bleistiftzeichnung, konfigurierbare Outlines und Schlagschatten. Wenn eine Auswahl aktiv ist, greifen Filter, Anpassungen, Spiegeln und Drehen nur innerhalb der Auswahl.

**Bedienung & Desktop**
- **Rechtsklick-Radialmenü** mit schnellen Aktionen passend zum aktiven Werkzeug.
- **Navigation:** Zoom mit Mausrad, Schwenken mit mittlerer Maustaste, vertikal scrollen mit `Strg + Mausrad`, horizontal mit `Shift + Mausrad`.
- **Zwischenablage & Dateien:** Kopiert/schneidet echte Auswahlen (`Strg+C` / `Strg+X` / `Strg+V`), erkennt Bilder direkt aus der Windows-Zwischenablage (inkl. im Explorer kopierter Dateien) und passt beim Erstellen einer neuen Datei (`Strg+N`) auf Wunsch die Größe direkt an.
- **Tabs & Single-Instance:** Mehrere geöffnete Bilder als Tabs. Unter Windows öffnen doppelt geklickte Bilddateien oder `.qdproj`-Projekte ein neues Tab im laufenden Fenster statt eines zweiten Prozesses.
- **Export:** PNG, JPEG, WebP, BMP, ICO und `.qdproj` (mit Ebenen) inklusive Kompressionsregler, Live-Vorschau und Dateigrößen-Prognose.

---

## Projektstruktur

```text
src/                Gemeinsames React + TypeScript Frontend
electron/           Electron Main/Preload-Backend + Icons
rust-tauri/         Optionales Tauri-v2-Backend (Rust) + Windows-Buildskript
public/             Statische Web-Assets & App-Icons
```

Beide Desktop-Varianten (Electron und Tauri) nutzen exakt denselben Code in `src/`. Die Tauri-Bridge (`src/services/tauriBridge.ts`) spiegelt die Desktop-API automatisch auf `window.electronAPI`, sobald die App über Tauri gestartet wird.

---

## Starten & Bauen

Voraussetzung für alle Varianten: **Node.js (ab v20)**.

### Web-Version (Entwicklung)

```bash
npm install
npm run dev
```

Läuft dann auf `http://localhost:3000`.

### Variante A: Electron (Windows NSIS & Portable)

```bash
npm install
npm run electron:start     # Lokal testen
npm run electron:build     # Baut Windows-Installer & Portable in release/
```

### Variante B: Rust / Tauri v2 (Schlankes Windows-Build)

Voraussetzungen unter Windows:
- **Rust / Cargo** (`winget install Rustlang.Rustup`)
- **Visual Studio C++ Build Tools** (`Microsoft.VisualStudio.2022.BuildTools` mit C++-Desktopentwicklung)

Das fertige Build-Skript prüft die Tools, beendet ggf. noch offene Instanzen, behält den Cargo-Dependency-Cache (`target\release\deps`) und kompiliert mit `CARGO_BUILD_JOBS=2` in niedriger Priorität, damit der Rechner nebenher benutzbar bleibt:

```cmd
cd rust-tauri
build-tauri-windows.cmd
```

Der Installer landet anschließend unter `rust-tauri\target\release\bundle\nsis\`.

Für die Tauri-Entwicklung im Live-Modus:

```cmd
cd rust-tauri
npm install
npm run dev
```
