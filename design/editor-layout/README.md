# Kompakter Editor mit Kompositionseinstellungen

Nachfolge der ersten Angleichung unter `design/editor-refresh/`.

- `editor-light.png` und `editor-dark.png`: echte Desktop-App bei 1440 × 960 Punkten.
- `preview-options.png`: Vorschauoptionen direkt an der Wiedergabeleiste.
- `editor-compact.png`: geprüftes Mindestfenster bei 1000 × 700 Punkten.

Oben rechts stehen Name, Bildformat, Pixelgröße, FPS und Dauer der aktiven
Komposition. Formatvorgaben und eigene Werte werden erst mit „Übernehmen“
über den vorhandenen Befehl `comp.settings` angewendet. Unveränderte Werte
werden nicht erneut gesendet, damit gebrochene Bildraten exakt erhalten bleiben.
Die Einstellungen folgen Kompositionswechseln und Undo/Redo.

Wiedergabe, Frame-Navigation und Zeitanzeige sitzen unter der Vorschau.
Wiederholung, Vorschaubereich, Start, Vorschauauflösung, FPS-Information und
Vorbereitungsstatus sind dort über „Vorschauoptionen“ erreichbar. Dafür wird
das bestehende Vorschaupanel wiederverwendet. Kompaktere Felder, Tabs, Abstände
und Timeline-Zeilen schaffen mehr Platz für Inhalt und Ebeneneigenschaften.

Prüfung am 01.11.2026:

- `bun run typecheck`: erfolgreich.
- `bun run test src/editor src/features/shell src/brand`: 299 Tests in 60 Dateien erfolgreich.
- Neue Tests decken Einstellungen, Validierung, exakte gebrochene Bildraten,
  Fehler, Kompositionswechsel, Vorschauoptionen, Navigation und die Aufteilung ab.
- In der Desktop-App die Formatvorgabe HD gewählt, übernommen und anschließend
  per Undo wieder auf Full HD zurückgesetzt; Felder und Vorschau folgten korrekt.
- Hellen/dunklen Modus, Vorschauoptionen und das Mindestfenster visuell geprüft.

Kein Produktions-Build und keine Rust-Tests: Build-Konfiguration und Rust-Code
wurden nicht verändert. FPS-/Daueränderungen sind durch Frontend-Tests abgesichert;
ein vollständiger Export-/Dateiformat-Regressionstest wurde nicht wiederholt.
