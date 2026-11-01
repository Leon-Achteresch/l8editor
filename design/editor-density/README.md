# Dichtere Editor-Bedienung

Aktuelle Screenshots der laufenden Desktop-App mit dem Demo-Projekt:

- `editor-dark.png`: 1440 × 960 Punkte, dunkler Modus.
- `editor-light.png`: dieselbe Oberfläche im hellen Modus.
- `editor-compact.png`: 1000 × 700 Punkte.
- `preview-options.png`: kompakte Vorschauoptionen.

Inputs, Selects und normale Buttons verwenden im vorhandenen kompakten Modus
24 Pixel Höhe. Die gemeinsamen UI-Primitives berücksichtigen diese Dichte;
ihre übrigen Größen und die normale Darstellung bleiben erhalten.
Tabs liegen in flachen Leisten ohne zusätzlichen Kapselrahmen.

Eigenschaften stehen mit Beschriftung, Wert und zwei Aktionen in einer Zeile.
Übernehmen und Keyframe setzen verwenden gemeinsame IconButtons mit 24 × 24
Pixeln Klickfläche, zugänglichen Namen und Tooltips. Die Aktionen bleiben
jederzeit sichtbar. Enter übernimmt den Wert weiterhin.

Projektvorschau, Panelüberschriften, Werkzeugleisten und Fußzeilen sind ebenfalls
verdichtet. Die Arbeitsaufteilung und Bearbeitungsbefehle wurden beibehalten.

Prüfungen am 01.11.2026:

- `bun run typecheck`: erfolgreich.
- `bun run test src/editor src/components/interaction src/features/shell src/brand`:
  312 Tests in 64 Dateien erfolgreich.
- Anschließend `bun run test src/editor/property-panel.test.tsx src/components/ui/button.test.tsx src/components/ui/input.test.tsx src/components/ui/button-usage.test.ts`:
  17 Tests in vier Dateien erfolgreich, einschließlich neuer Absicherung von
  Übernehmen per Icon-Aktion und Enter.
- Laufende Desktop-App bei 1440 × 960 und 1000 × 700 Punkten visuell geprüft;
  dunkler/heller Modus und Vorschauoptionen kontrolliert.

Kein Produktions-Build und keine Rust-Tests: Build-Konfiguration und Rust-Code
wurden nicht verändert. Export und Dateiformate wurden nicht erneut geprüft.
