# Menü-Entwürfe

Drei statische Konzepte auf einem aktuellen Screenshot der echten L8-Desktop-App mit dem Demo-Projekt. Header und geöffnete Befehlsoberflächen sind HTML/CSS-Mockups. Die eigene Windows-Fenstersteuerung ist ein Entwurf; die Aufnahme stammt von macOS. Es wurde kein Editor-Verhalten geändert.

- `01.html` / `01.png`: Alle neun Kategorien im kompakten L8-Menü. Gut auffindbar, braucht einen zusätzlichen Klick.
- `02.html` / `02.png`: Kontextbezogene Aktionen für eine ausgewählte Ebene. Auswahl und Aktionsmenü sind exemplarisch ergänzt; der Screenshot darunter zeigt den ursprünglichen Zustand. Keyframe-Aktionen würden nur mit passender Auswahl aktiviert. Zeichenwerkzeuge müssten bei der Umsetzung weiterhin im Viewer erreichbar bleiben.
- `03.html` / `03.png`: Zentrale Suche mit Kategorien, Kontext und Vorschlägen. Bei der Umsetzung die bestehende CommandPalette erweitern. Ein sichtbarer Menüzugang bleibt für die Erkundung erhalten.

Empfehlung: Variante 2 als Arbeitsoberfläche, Variante 1 als vollständiger Menüzugang und Variante 3 als gemeinsamer Suchweg. Projektname öffnet Dateiaktionen; Ebene, Effekt und Animation folgen der Auswahl; Ansicht und Fenster liegen unter Layout; Hilfe bleibt im L8-Menü auffindbar. macOS kann dieselben Befehle zusätzlich in seiner Systemmenüleiste anbieten. Windows erhält eine eigene integrierte Titelleiste mit freier Ziehfläche und eigenen Fensterbuttons. Bei der Umsetzung Tastaturzugang, Fokus und Alt-Menüzugriff berücksichtigen.

Die PNG-Dateien wurden aus den HTML-Entwürfen gerendert und visuell geprüft. Keine TypeScript-, React- oder Konfigurationsänderungen, deshalb keine Test- oder Build-Läufe.
