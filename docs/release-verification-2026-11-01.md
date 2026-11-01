# Release-Prüfung vom 01.11.2026

## Änderungen

- Gemeinsame Inputs mit einheitlicher Feldfläche, Rundung und Fokusdarstellung;
  Buttons mit feinen Konturen und dezenter Tiefe, orientiert am lokalen l8db.
  Kontrast-Tokens und die vorhandenen zentralen UI-Komponenten bleiben erhalten.
- Select-Menüs öffnen am Auslöser, standardmäßig darunter, mit Innenabstand,
  linksbündigem Wert und Chevron am rechten Rand. Radix steuert Fokus, Kollisionen
  und Unmount; Öffnen/Schließen verwenden die gemeinsamen Motion-Tokens und
  berücksichtigen reduzierte Bewegung.
- Buttons benötigen innerhalb von Formularen einen ausdrücklichen Submit-Typ.
  Nebenaktionen lösen dadurch kein versehentliches Absenden aus.
- Neue Kompositionen lassen sich über einen eigenen Dialog mit Formatvorlagen,
  frei wählbarer Größe, Bildrate und Dauer konfigurieren. Kopfzeile, Menü,
  Befehlssuche und Tastaturkürzel führen in denselben Ablauf. Die Felder und
  Validierung werden mit den bestehenden Kompositionseinstellungen geteilt.
- Zwei Animationsvorlagen im Inspector: Einblenden und Von unten, bis 0,6 Sekunden
  ab dem Abspielkopf, mit Easy Ease. Die bisherigen Zielwerte bleiben erhalten.
  Ein Batch bildet genau einen Undo-Schritt. Bereits animierte oder durch
  Expressions gesteuerte Zielparameter werden nicht überschrieben.
- Werkzeug-/Ansichtskürzel erreichen die Arbeitsfläche auch bei geschlossenem
  Kopfmenü. Die alte Suche nach nicht mehr vorhandenen Toolbar-Buttons entfällt.
- Escape stoppt die Wiedergabe auch bei fokussierter Arbeitsfläche. Offene Menüs,
  Dialoge, Eingabefelder und fokussierte Schieberegler sind vor Editor-Hotkeys
  geschützt. Rückschritt ergänzt Entfernen beim Löschen; explizite eigene
  Rückschritt-Belegungen haben Vorrang.

## Automatische Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| `bun run typecheck` | erfolgreich; zusätzlich im finalen Build ausgeführt |
| `bun run test --maxWorkers=2` | 476 Tests in 106 Dateien bestanden |
| `bun run build` | erfolgreich |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | 49 bestanden, 5 manuelle Benchmarks ignoriert |
| Engine: `l8engine-automation`, `l8engine-keyframe`, `l8engine-project`, jeweils `--lib` | 57 + 41 + 47 = 145 bestanden |
| `git diff --check` | erfolgreich |

Engine-Aufruf:

```sh
CARGO_TARGET_DIR="$PWD/src-tauri/target" cargo test \
  --manifest-path src-tauri/engine/Cargo.toml \
  -p l8engine-keyframe -p l8engine-project -p l8engine-automation --lib
```

Die native Suite enthält reale Render-/Exportprüfungen, unter anderem einen
verschachtelten Export in vierzehn Formaten inklusive Alpha. Native Aufrufe
werden in diesen Rust-Tests nicht durch Frontend-Mocks ersetzt.

Ein erster unbeschränkter Frontend-Gesamtlauf wurde wegen zahlreicher
Zeitüberschreitungen während der gleichzeitigen Rust-Neukompilierung abgebrochen.
Der vollständige Abschlusslauf mit zwei Workern lief ohne Fehler. Ein
Exportfortschrittstest hält seinen simulierten Renderstatus jetzt auch über
Polling-Abfragen konsistent; dadurch verschwindet der Stoppen-Button nicht
während des Tests durch eine widersprüchliche Mock-Antwort.

Der Build meldet weiterhin einen JavaScript-Chunk über 500 kB
(ungefähr 831 kB, gzip 260 kB). Das ist eine Größenwarnung, kein Buildfehler.

## Computer Use: Desktop

Geprüft in der laufenden Tauri-App auf macOS über `cua_repl`, mit echter
Tastatur-/Mausbedienung und aktuellen Screenshots. Sichtkontrolle der
Editoransicht und der geöffneten Select-Menüs im Exportdialog in heller und
dunkler Darstellung sowie des Kompositionsdialogs in heller Darstellung: Ausrichtung, Padding, Größen,
Fokus und Überlagerungen am Auslöser. Die ursprüngliche helle Darstellung wurde
nach der Prüfung wiederhergestellt. Zusätzlich wurde der Kompositionsdialog im
Browser bei ungefähr 1280 × 720 Pixeln visuell geprüft. Die native Engine steht
im Browser nicht zur Verfügung; dort wurde keine Videobearbeitung behauptet.

Ein fiktiver Firmenfilm wurde vollständig über die Oberfläche erstellt:

1. Komposition `NORDWERK — Brand Film`, 960 × 540, 30 fps, vier Sekunden.
2. Titel und Claim mit dem Textwerkzeug erstellt, Text per Cmd+Enter übernommen,
   Position und Skalierung über numerische Felder angepasst.
3. Akzentlinie mit dem Formwerkzeug gezeichnet und per Enter umbenannt.
4. Titel über Von unten animiert, Claim und Linie zeitversetzt eingeblendet.
   Die erzeugten Positions-/Deckkraft-Keyframes erschienen im Inspector.
5. Titelanimation als einen Schritt rückgängig gemacht und per Redo vollständig
   wiederhergestellt. Erneutes Anwenden schützt die bestehenden Keyframes.
6. Wiedergabe über Leertaste gestartet und nach dem Escape-Fix mit fokussierter
   Arbeitsfläche per Escape erfolgreich gestoppt; Leertaste stoppt ebenfalls.
7. Projekt über den nativen Speicherdialog gespeichert und erneut geöffnet.
   Der gespeicherte Stand enthält alle drei Ebenen und deren Animationen.
8. Exportdialog mit mehreren Kompositionen und Tastaturauswahl geprüft und H.264
   über den normalen Exportbutton ausgegeben. Die Oberfläche meldete
   „Export abgeschlossen“.
9. Ausgabedatei mit `ffprobe -count_frames` decodiert: H.264, 960 × 540,
   30/1 fps, genau 120 Frames und 4,000000 Sekunden. Ein Kontaktbogen aus der
   tatsächlich exportierten Datei bestätigt die zeitversetzte Animation.
10. Exportierten Film über Cmd+I importiert und als Videoebene dargestellt,
    per Cmd+D dupliziert und mit Entfernen sowie nach der Korrektur mit
    Rückschritt gelöscht. Die Rückschritt-Prüfung erfolgte mit explizit
    ausgewähltem Duplikat.
11. Der native Schutzdialog vor dem Projektwechsel wurde mit Abbrechen geprüft:
    Der aktuelle Stand blieb erhalten. Anschließend wurden ausschließlich die
    ungespeicherten Import-/Duplikatversuche verworfen und die gespeicherte Datei
    erneut geladen: drei Ebenen und Status „Auf aktuellem Stand“.
12. Befehlszentrale per Cmd+Shift+P geöffnet, Neue Komposition gesucht und per
    Enter in den neuen Dialog gewechselt; Abbrechen erzeugt keine Komposition.

Die Computer-Use-Tastencodes wurden beim Undo/Redo an das deutsche
Tastaturlayout angepasst. Das war eine Eigenschaft der Eingabesteuerung;
die Anwendung verwendet weiterhin ihre logischen Cmd+Z-/Cmd+Shift+Z-Belegungen.

Artefakte außerhalb des Repositorys:

- `/Users/leon/Projekte/l8editor-release-qa/nordwerk.ecproj`
- `/Users/leon/Projekte/l8editor-release-qa/nordwerk_h264.mp4`
- `/Users/leon/Projekte/l8editor-release-qa/nordwerk-contact-sheet.png`

## Noch offene Release-Prüfungen

- Signierte/distribuierte Installer, frische Installation und der echte
  Updater-Ablauf wurden hier nicht ausgeführt.
- Die reale Anmeldung im Produktionsbuild wurde nicht erneut durchlaufen.
  Der praktische Editor-Test verwendete die vorhandene Entwicklungs-App;
  Authentifizierungseinstellungen wurden dafür nicht verändert.
- Windows und Linux wurden nicht praktisch getestet.
- Langzeitprojekte, sämtliche Effekt-/Audio-/Codec-Kombinationen und GPU-Pfade
  sind durch diesen gezielten Durchlauf nicht vollständig abgedeckt.

Die bereits vorliegenden uncommitteten Änderungen blieben erhalten und wurden
nicht in die Commits dieses Durchlaufs aufgenommen. Die Prüfergebnisse beziehen
sich auf den gesamten geprüften Arbeitsstand einschließlich dieser Änderungen.
