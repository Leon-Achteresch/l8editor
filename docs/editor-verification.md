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

## Desktop-Prüfung und Grenzen

Die Tauri-App wurde gestartet und ihr Fenster visuell geprüft. Die erste
Ansicht zeigte die verbundene Engine und die Editor-Panels. Während der weiteren
Prüfung wurde aus paralleler Arbeit eine Authentifizierung vorgeschaltet.
Das aktuelle Fenster meldete fehlende `VITE_CLERK_PUBLISHABLE_KEY`- und
`VITE_CONVEX_URL`-Konfiguration. Deshalb ist keine vollständige durchgeklickte
Desktop-Prüfung der Bearbeitungsabläufe abgeschlossen. Die Authentifizierung
wurde dafür nicht umgangen oder umkonfiguriert.

Getestet wurde auf diesem macOS-System. Andere Betriebssysteme, Browser-WASM,
GPU-Pfade, Langzeitstabilität und alle ursprünglichen Codec-/Effektkombinationen
wurden in diesem Schritt nicht vollständig geprüft. Der Funktionsumfang und
die noch offenen grafischen Werkzeuge stehen in `engine-integration.md`.
