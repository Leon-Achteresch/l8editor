# Quiet in der App

Die am 1. November 2026 ausgewählte Richtung aus der
[Skill-Studie](../skill-comparison-2026-11-01/README.md) ist umgesetzt.

- Anmeldung: zentrierte, kompakte Fläche mit Logo und Clerk-Formular; keine Slogans.
- Einstellungen: 600 px breite Fläche, kurze Bereichsnavigation und Theme-Vorschauen.
- Projekte und Kompositionen: kompakte Listen mit Aktionen im Fußbereich.
- Add-ons: einzelnes Werkzeug direkt öffnen; weitere Werkzeuge bleiben über die
  Navigation erreichbar, sobald der Katalog mehr als einen Eintrag enthält.
  Text und Format sind sofort sichtbar. Stil, Markierung und Timing stehen unter
  „Weitere Optionen“. Die Auswahl bleibt beim Zuklappen erhalten.

Bestehende Button-, Input-, Select-, Dialog- und Motion-Komponenten werden
weiterverwendet. Die App-Shell und die Befehls-/Engine-Logik wurden nicht geändert.

## Aktuelle Screenshots

[Einstellungen](settings.png) · [Projekte](projects.png) ·
[Kompositionen](compositions.png) · [Add-ons](addons.png) · [Anmeldung](login.png)

[Schmale Einstellungen](settings-narrow.png) ·
[Geöffnete Optionen bei 390 px](addon-options-narrow.png) ·
[20 Projekte bei 640 × 500 px](projects-overflow.png)

Die Einstellungen und der Systemstatus wurden über die laufenden App-Routen
geprüft. Projekte und Kompositionen wurden mit echten Komponenten und
Beispieldaten in einem temporären Vite-Einstieg geprüft. Add-ons verwenden den
echten Vorschau-/Formularcode; die Engine-Aktion war im visuellen Test ersetzt.
Die Anmeldung wurde mit dem echten Clerk-Formular geprüft, ohne sich anzumelden.
Der temporäre Einstieg wurde anschließend entfernt.

## Validierung

- `bun run typecheck` erfolgreich.
- 64 betroffene Tests in elf Dateien erfolgreich, einschließlich Auswahl der
  Darstellung, Settings-Navigation, Projektaktionen, Auth-Zustände, Add-on-
  Erzeugung und Erhalt der eingeklappten Optionen.
- Nach Anpassung des Format-Indikators die vier Add-on-Tests erneut erfolgreich.
- Visuelle Prüfung in Hell und Dunkel bei 1280 und 390 px Breite, zusätzliche
  Prüfung einer Liste mit 20 langen Dateinamen bei 640 × 500 px. Kein horizontaler
  Überlauf; die Projektaktionen bleiben auch bei langer Liste sichtbar.
- `git diff --check` erfolgreich.

Kein neuer Produktions-Build und keine Rust-Prüfungen: Build-Konfiguration und
Rust-Code wurden für Quiet nicht geändert. Native Dateidialoge, Engine-Generierung,
Updates und ein vollständiger Login wurden nicht Ende zu Ende geprüft.
