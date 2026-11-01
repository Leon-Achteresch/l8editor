# Linear-Redesign: Abschlussprüfung vom 01.11.2026

## Gestaltungsrichtung

Die vom Nutzer gelieferte Referenz „midnight precision instrument“ wurde als
Dark-first-System umgesetzt: Near-Black-Flächen, feine Konturen, Inter Variable,
6-px-Controls, 12-px-Dialoge und ein sparsamer Acid-Lime-Akzent für Hauptaktionen.
Die äußere Shell mit Header, Rail und Arbeitsfläche bleibt strukturell erhalten.
Palette, Einstellungsseiten und Editor-Inhalte wurden neu gestaltet.

Motion für React verwendet weiterhin die gemeinsamen Provider und Motion-Tokens:
Auswahlindikatoren mit Layout-Springs, animierte Dialoge und Popover, Übergänge
zwischen Einstellungen und Tab-Inhalten sowie Feedback bei der Formatauswahl.
Reduced Motion wird über den bestehenden MotionProvider und die jeweiligen
Helfer berücksichtigt. Select-Menüs verwenden weiterhin die zentralen
CSS-Motion-Tokens und Radix-Zustände.

Die ruhenden Feldkonturen sind bewusst subtil und erreichen nicht überall 3:1.
Die Kontrastprüfung testet jetzt die tatsächlich verwendete Fokuskontur statt
nur des alten, für diese Felder nicht mehr verwendeten Input-Tokens. Das ist
keine Zusage, dass jede ruhende Feldgrenze den Nichttext-Kontrast erfüllt.

Die vier Design-Commits von Opus 5.5 (Work, xhigh):

- `b11b629`: Tokens, Inter Variable, Motion-Grundbausteine.
- `b9d9c43`: Befehlspalette und L8-Menü.
- `2b15623`: Einstellungen.
- `5f23654`: Editor-Panels und neutrale Exportauswahl.

## Abschlusskorrekturen

Zwei neue Regressionstests reproduzierten zunächst den Verlust des Fokus nach
„Neue Komposition“. Nach der Korrektur kehrt der Fokus zum auslösenden
Header-Button zurück. Beim Aufruf aus der Palette geht er nach deren Unmount
zum stabilen Button „Befehle suchen …“. Beide Wege wurden zusätzlich in der
nativen App mit Escape geprüft.

Der Keyframe-Streifen verwendete einen nicht mehr vorhandenen
`data-studio-control=button`-Selektor. Deshalb liefen seine Rauten im normalen
Layout statt auf ihren Zeitpositionen. Die Positionsregel adressiert jetzt die
tatsächlichen Buttons; Größe und Darstellung kommen weiterhin vom gemeinsamen
IconButton. Die Rauten bei 0,6 und 1,2 Sekunden sind in der Viersekunden-
Komposition korrekt verteilt und lassen sich zur Zeitnavigation anklicken.

Der Timeline-Zoom besitzt jetzt einen neutralen, kompakten Track und Thumb mit
einer 20-px-Interaktionsfläche und eigenem Fokusfeedback statt der abweichenden
nativen Darstellung. Es bleibt ein Input aus der gemeinsamen Basiskomponente.

## Visuelle Prüfung und Computer Use

Der Subagent prüfte Palette, Einstellungen und Kompositionsdialog im Browser
bei 1280 × 800 Pixeln, in heller und dunkler Darstellung. Seine Tastaturprüfung
umfasste Suche, Bereichswechsel mit Tab, Pfeiltasten, Enter, Escape und
Fokuswiederherstellung.

In der anschließenden Hauptprüfung ließ sich die laufende Tauri-App über
`cua_repl` aufnehmen und bedienen. Geprüft wurde der gefüllte Editor mit dem
bereits vorhandenen NORDWERK-Testprojekt:

- Editor mit Bildvorschau, Projektbereich, Inspector und Timeline in Hell/Dunkel.
- Nativer Exportdialog in Hell/Dunkel: Padding, Ausrichtung, Checkboxen,
  neutrale Mehrfachauswahl von H.264 und ProRes sowie geöffnetes
  Kompositions-Dropdown. Es wurde für diese Sichtprüfung kein weiterer Export
  gestartet; der frühere reale Exportnachweis bleibt im Release-Prüfbericht.
- Palette im nativen WebView: Cmd+Shift+P, Suche nach Neue Komposition, Enter,
  Escape und Rückkehr des Fokus zum Suchbutton.
- Kompositionsdialog über den Header: Escape und Rückkehr zum Header-Button.
- Einstellungs-Popover und vollständige Seite App & Updates im nativen WebView.
  Der reale Updatebutton ist in der Entwicklungs-App nachvollziehbar gesperrt.
- Angepasster Zoom-Regler und zeitlich korrekt verteilte Keyframe-Rauten anhand
  neuer Screenshots; Klick auf einen Keyframe stellt 0,600 Sekunden ein.

Der Zoom wurde nach der Prüfung auf 1 zurückgesetzt. Die Anwendung bleibt im
Dark Mode mit dem gespeicherten Testprojekt. Es wurden keine neuen Projekt-
oder Mediendaten geschrieben und keine Authentifizierungseinstellungen geändert.

Archivierte Browser-Screenshots des Subagenten liegen unter
`/Users/leon/Projekte/l8editor-release-qa/linear/`:

- `m-palette-scope-dark-1280.png`
- `m-settings-page-dark-1280.png`
- `m-new-composition-dark-1280.png`
- `m-editor-light-1280.png`

Die zusätzliche native Sichtprüfung erfolgte über die direkt ausgegebenen
Computer-Use-Screenshots; sie wurde nicht als lokale Screenshot-Datei gespeichert.

## Prüfungen

- Gesamter Arbeitsstand nach der Fokuskorrektur:
  `bun run test --maxWorkers=2` — 481 Tests in 107 Dateien bestanden.
- Nach der abschließenden Keyframe-/Zoom- und Kontrasttest-Anpassung:
  `bun run test src/brand/design-tokens.test.ts src/editor/property-panel.test.tsx src/editor/timeline/LayerTimeline.test.tsx src/editor/editor-shell.test.tsx --maxWorkers=2`
  — 60 Tests in vier Dateien bestanden.
- `bun run typecheck` — erfolgreich.
- Finales `bun run build` — erfolgreich; weiterhin Größenwarnung für den
  Hauptchunk (etwa 913 kB, gzip 282 kB).
- `git diff --check` — erfolgreich.

Die zusätzlichen Rust-Tests wurden für dieses reine Frontend-Redesign nicht
erneut ausgeführt. Die zuvor bestandenen 194 Rust-Tests und die Grenzen der
Releaseprüfung sind in `release-verification-2026-11-01.md` dokumentiert.
Signierter Installer, echter Updateablauf, Produktionsanmeldung und praktische
Windows-/Linux-Prüfung sind dadurch weiterhin nicht nachgewiesen.

Fremde uncommittete Arbeit wurde nicht pauschal übernommen. Im vorhandenen,
noch uncommitteten Health-Routentest wurde die erwartete Überschrift vom
Subagenten an „Systemstatus“ angepasst; diese Änderung gehört zur bereits
vorliegenden neuen Route und bleibt mit deren Änderungen im Arbeitsstand.
