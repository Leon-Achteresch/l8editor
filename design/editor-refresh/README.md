# Editor im L8 Console System

Aktuelle Screenshots der laufenden macOS-Desktop-App mit dem echten Demo-Projekt
„L8 Engine Intro“, ausgewählter Textebene und 1440 × 960 Punkten Fenstergröße.
Die Aufnahmen enthalten den nativen Fensterrahmen und Schatten.

- `editor-dark.png`: dunkler Editor mit Eigenschaften und Timeline.
- `editor-light.png`: heller Editor mit denselben Inhalten.
- `editor-effects.png`: dunkler Editor mit Effektbereich.

Der Editor erbt jetzt Schrift, Materialflächen, Akzentfarben und Geometrie aus
`src/brand/tokens.css`. Die frühere separate Effectcraft-Palette wurde entfernt.
Befehle, Datenfluss, Tastaturkürzel und Engine-Verhalten wurden nicht verändert.

Prüfung am 01.11.2026:

- `bun run typecheck`: erfolgreich.
- `bun run test src/editor src/features/shell src/brand`: 284 Tests in 57 Dateien erfolgreich.
- `cargo build --manifest-path src-tauri/Cargo.toml --bin l8editor`: erfolgreich;
  für die visuelle Prüfung war ein aktueller lokaler Desktop-Build erforderlich.
- Desktop visuell bei 1440 × 960 und 1000 × 700 Punkten geprüft: Demo,
  Ebenenauswahl, Eigenschaften, Effekte, Datei-/Ebenenaktionen, heller/dunkler Modus.
- Browser: Leerzustand bei Desktop-, Tablet- und schmalen Fensterbreiten geprüft.
  Die Bearbeitungs-Engine steht regulär nur in der Desktop-App zur Verfügung.

Kein erneuter Produktions-Build und keine Rust-Tests: Build-Konfiguration und
Rust-Code wurden für diese reine Oberflächenanpassung nicht verändert.
Die Prüfung ersetzt keinen vollständigen Export-/Dateiformat-Regressionstest.
