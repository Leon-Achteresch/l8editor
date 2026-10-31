# L8 Editor: Prüfstand vom 31.10.2026

## Frontend und native Integration

`bun run build`: erfolgreich, einschließlich der TypeScript-Prüfungen.
Vite meldet weiterhin einen großen Produktions-Chunk; dies ist kein Buildfehler.

`bun run test`: 54 Tests in 18 Dateien erfolgreich. Das umfasst auch die
parallel ergänzten Auth-, Backend- und Markenprüfungen zum Zeitpunkt des Laufs.
Das gemeinsame Testsetup berücksichtigt sowohl Browser- als auch Node-Tests.

`cargo test --manifest-path src-tauri/Cargo.toml --lib`: vier Integrationstests
erfolgreich, ohne gemockten Renderer oder Encoder:

1. Exakte rote Pixel eines gerenderten Frames, unterschiedliche Animationsframes,
   H.264-Ausgabe und anschließender Import durch die Produktions-Medienverarbeitung.
2. Engine-Session mit Undo/Redo, Vorschau, Speichern/Öffnen und ungültigen Befehlen.
3. Verschobene, auf 200 % gestreckte Ebene: Keyframe-Ebenenzeit und
   Kompositionszeit, Easy Ease, atomisches Löschen, Undo und Snapshot ohne Auswahl.
4. Effektbibliothek, Gaussian Blur auf einer konkreten Ebene, Bearbeiten eines
   Effektparameters, Vorschau und Undo.

Die neuen UI-Tests prüfen insbesondere numerische Vektoreingaben, die Ablehnung
unvollständiger Zahlen, explizite Ziel-Ebenen, Zeitbasis, Keyframe-Navigation,
Undo-taugliche Keyframe-Batches, veränderte Auswahl/Zeit, deaktivierte Controls,
Effektsuche, Timeline-Scrubbing und fehlgeschlagene Vorschauen. Bei einem
Renderfehler bleibt kein Bild einer vorherigen Komposition stehen.
Die Lizenzansicht enthält die Originalhinweise und ist über einen nativen
HTML-Dialog erreichbar.

## Zusätzliche Engine-Prüfungen

`cargo test --manifest-path src-tauri/engine/Cargo.toml -p l8engine-keyframe -p l8engine-project -p l8engine-automation --lib`
(mit gemeinsamem `CARGO_TARGET_DIR`): 145 Tests erfolgreich:
57 Automations-, 41 Keyframe- und 47 Projektmodelltests. Zusammen mit den
Frontend- und nativen Integrationstests sind 203 Tests erfolgreich ausgeführt.

Die Engine-Dateien sind mit dem vorhandenen rustfmt-Profil formatiert;
`cargo fmt --manifest-path src-tauri/engine/Cargo.toml --all -- --check` ist grün.

Die abschließende Kompilierprüfung ist ebenfalls erfolgreich:
`cargo check --manifest-path src-tauri/engine/Cargo.toml -p l8engine-ui-egui -p l8engine --all-targets`.
Dabei wurden Bibliothek, Desktop-Einstieg, Tests und Beispiele typgeprüft;
die ursprünglichen egui-UI-Tests wurden damit nicht vollständig ausgeführt.
Die verbliebene ungültige Update-Konstante wurde durch eigene L8-Metadaten
ersetzt. Ohne eigene Releasequelle bleibt der Updater deaktiviert.

## Erste Desktop-Prüfung vor der Anmeldung und Grenzen

Die Tauri-App wurde gestartet und ihr Fenster visuell geprüft. Die erste
Ansicht zeigte die verbundene Engine und die Editor-Panels. Während der weiteren
Prüfung wurde aus paralleler Arbeit eine Authentifizierung vorgeschaltet.
Das damalige Fenster meldete fehlende `VITE_CLERK_PUBLISHABLE_KEY`- und
`VITE_CONVEX_URL`-Konfiguration. Deshalb ist keine vollständige durchgeklickte
Desktop-Prüfung der Bearbeitungsabläufe abgeschlossen. Die Authentifizierung
wurde dafür nicht umgangen oder umkonfiguriert.

Getestet wurde auf diesem macOS-System. Andere Betriebssysteme, Browser-WASM,
GPU-Pfade, Langzeitstabilität und alle ursprünglichen Codec-/Effektkombinationen
wurden in diesem Schritt nicht vollständig geprüft. Der Funktionsumfang und
die noch offenen grafischen Werkzeuge stehen in `engine-integration.md`.

## Zwischenstand: Hintergrundprüfung nach erfolgreicher Anmeldung

Der angemeldete Editor wurde anschließend direkt über die native
Bedienungshilfe geprüft (agent-desktop, Hintergrundsteuerung):

- Neue Komposition und Textebene angelegt; der Inspector zeigt die nativen
  Transformationswerte und die ausgewählte Ebene korrekt an.
- Positions-Keyframes bei 0 und beim nächsten Frame (0,033 s) gesetzt; beide
  Keys erscheinen im Inspector. Der Versuch wurde durch einen parallelen
  Entwicklungs-Neustart unterbrochen, nicht durch einen beobachteten App-Crash.
- Demo-Projekt geöffnet und das gerenderte 2D-Intro visuell geprüft.
- Gaussian Blur aus der Effektbibliothek ausgewählt und angewendet; der neue
  Effekt erschien neben Glow im Eigenschaftenbaum. Undo entfernte den Effekt,
  Redo war ausführbar; die zusätzliche Änderung wurde am Ende wieder mit Undo
  zurückgenommen.
- Die 3D-Showcase-Komposition geöffnet und ihr Bild mit Kamera, perspektivischen
  Ebenen, Boden und Schatten visuell geprüft.
- Lizenzdialog geöffnet und über seinen Schließen-Button wieder geschlossen.

Die automatische Texteingabe über AXValue/AXSelectedText wurde von den
kontrollierten WebKit-Feldern nicht übernommen. Beide Versuche wurden durch
frische Zustandsabfragen geprüft; daraus wird kein erfolgreicher Eingabetest
und kein nachgewiesener Fehler bei normaler Tastatureingabe abgeleitet.
Für sichtbare Maus-/Tastatursteuerung wurde die nach dem verwendeten Skill
notwendige Freigabe angefragt. Bis zu dieser Freigabe bleiben Werteingabe,
Speichern/Laden und Export als vollständige UI-Abläufe unbestätigt. Die zuvor
ausgeführten nativen Datei- und Exporttests bleiben davon getrennte Nachweise.

Mehrere parallele Entwicklungsänderungen lösten während des Tests App-Neustarts
und Hot Reloads aus. Das Demo blieb zuletzt in der 3D-Ansicht geöffnet; es wurde
keine Projektdatei geschrieben und keine Konto-/Anmeldeeinstellung geändert.

## Abgeschlossene Eingabe-, Datei- und Exportprüfung mit Computer Use

Nach der Freigabe sichtbarer Maus-/Tastatureingaben wurden die Abläufe mit
`cua_repl` durchgeführt. Damit Computer Use den Entwicklungsprozess auswählen
konnte, wurde derselbe lokal gebaute Debug-Binärcode als temporäres, ad hoc
signiertes macOS-App-Bundle unter `/tmp/l8-desktop-qa/L8 Editor.app` vorbereitet.
Die Testoberfläche verwendete den laufenden lokalen Entwicklungsserver. Es
wurden keine Anmeldedaten ausgelesen oder Sicherheitseinstellungen verändert.

Erfolgreich unmittelbar in der Oberfläche geprüft:

- Eigene Komposition `Desktop QA`, 320 × 180 Pixel, 30 fps, eine Sekunde Dauer.
- Texteingabe `L8 QA` und Positionswerte über echte Tastatureingabe übernommen.
- Positions-Keyframes bei 0 und 0,467 s gesetzt, Easy Ease angewendet und
  `Bezier / Bezier` im Inspector bestätigt.
- Zweiten Key gelöscht und per Undo mit Wert und Bezier-Interpolation restauriert.
- Projekt nach `/tmp/l8-desktop-qa/desktop-qa.ecproj` gespeichert.
- Positionswert anschließend von 40 auf 120 verändert; erneutes Öffnen der Datei
  stellte den gespeicherten Wert 40 und beide Keyframes wieder her.
- Export über die UI nach `/tmp/l8-desktop-qa/desktop-qa.mp4` ausgeführt.
- Der externe Decoder `ffprobe -count_frames` bestätigte H.264, 320 × 180,
  30/1 fps, 30 decodierbare Frames und genau 1,000000 s Dauer.
- Exportierten Clip über die UI als Video-Footage importiert und gerendert.
- Am Ende wieder die gespeicherte Projektdatei geöffnet; zusätzliche Testebenen
  und Importversuche wurden nicht in die ursprüngliche Testdatei geschrieben.

Gefundene und korrigierte Fehler:

1. Befehls- und Effektlisten zeigten implizit den ersten Eintrag als ausgewählt,
   während der React-Zustand leer blieb. Dadurch ließ sich der erste einzelne
   Suchtreffer durch bloßes Anklicken nicht aktivieren. Ein expliziter leerer
   Eintrag hält beide Zustände synchron. Nicht mehr sichtbare Befehle sind nicht
   ausführbar. Die Regressionstests schlugen vor der Korrektur in beiden Panels
   fehl und sind danach grün. Beide ersten Suchtreffer wurden anschließend per
   Computer Use angeklickt und erfolgreich ausgeführt.
2. Der Projektbereich erstellte Text immer bei [640,360]. In der kleinen
   Testkomposition lag er damit außerhalb des Bildes. Die feste Vorgabe wurde
   entfernt: Die Engine setzt die Position anhand der aktiven Komposition.
   Eine neue Textebene zeigte im UI anschließend [160,90,0]. Diese kleine
   Korrektur liegt in `src/editor/project-panel.tsx`, das parallel im Rahmen
   eines noch offenen UI-Refaktors neu angelegt wurde. Der fremde Refaktor
   wird deshalb nicht zusammen mit dem isolierten Auswahl-Fix committed.

Nach den Codeänderungen erfolgreich: `bun run typecheck` und
`bun run test src/editor` (18 Tests in neun Dateien). Die Rust-Engine wurde in
diesem Schritt nicht verändert. Die Produktions-/Native-Gesamtprüfungen aus dem
vorherigen Abschnitt wurden daher nicht ohne Anlass erneut ausgeführt.

Diese Nachprüfung ersetzt die zuvor offenen Eingabe-, Speichern/Laden- und
Exportnachweise für das beschriebene Testprojekt. Sie ist kein Nachweis für
sämtliche Dateiformate, Audiopipelines, GPU-Pfade oder komplette professionelle
Produktionsprojekte.
