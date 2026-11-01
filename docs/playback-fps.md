# Dauerhafte 60 FPS: Berechnung und Messung

**Das strikte 60-FPS-Ziel wird aktuell nicht durchgehend eingehalten.** Ein
schneller Wiedergabestart und Editorinteraktionen unter 100 ms belegen keine
konstante Videobildrate. Für 60 FPS steht pro Frame ein Zeitraum von
`1000 / 60 = 16,6667 ms` zur Verfügung. Das umfasst die rechtzeitige Verfügbarkeit
der Pixel und deren Darstellung. Reine Renderdurchsätze oder gute Mittelwerte
reichen dafür nicht.

Ein Full-HD-RGBA-Frame umfasst `1920 × 1080 × 4 = 8.294.400 Byte`. Eine einzige
vollständige Pixelkopie bei 60 FPS bewegt damit 497.664.000 Byte/s, also etwa
474,61 MiB/s. Weitere Kopien und GPU-Transfers kommen hinzu. Verlustfreie
Delta-Pakete reduzieren gespeicherte beziehungsweise übertragene Daten; das
Canvas erhält weiterhin ein vollständiges rekonstruiertes Bild.

## Aktuelle Messung auf dem Apple M3

Drei aufeinanderfolgende **60-Sekunden-Läufe**, 1920 × 1080, Komposition und
Player mit 60 FPS, vier native Renderworker. Der erste Fall hält 30 Frames im
RAM. Der zweite verwendet den begrenzten Dateicache mit 300 Frames und beginnt
während der Vorbereitung. Der dritte startet aus derselben vollständig
vorbereiteten Datei. Fehlende Blöcke müssen dort weiter nachgeladen werden.

| Fall | Ø Canvas-FPS | Wenigste Bilder in 1 s | P99 Bildabstand | Größter Bildabstand | Übersprungene Frames | Callbacks ohne verfügbares Bild |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| RAM, laufende Vorbereitung | 59.96 | 59 | 18 ms | 40 ms | 2 | 0 |
| Datei, laufende Vorbereitung | 58.95 | 44 | 32 ms | 50 ms | 51 | 12 |
| Datei, fertig vorbereitet | 55.10 | 40 | 34 ms | 49 ms | 283 | 11 |

Die durchschnittliche vollständige Vorbereitung erreicht beim RAM-Fall
177.51 FPS und beim 300-Frame-Dateifall
118.67 FPS. Dennoch scheitert die gleichmäßige
Darstellung. Der Player benötigt in diesen Fällen höchstens 3/5/4 ms pro
Callback, einschließlich Rekonstruktion, Preload-Aufruf und Canvas-Übergabe.
Asynchrone IPC-Verarbeitung, andere Main-Thread-Arbeit und tatsächliche
GPU-Ausgabe sind darin nicht vollständig enthalten. Die Messung trennt diese
Ursachen nicht abschließend; Dateicachewartezeiten und verspätete beziehungsweise
wiederholte Frame-Callbacks sind direkt sichtbar.

Der fertige Cachelauf war hier langsamer als der progressive Lauf. Das sind
sequenzielle Beobachtungen, kein kontrollierter Beweis für einen Nachteil des
Vorbereitens: Callback-Phasenlage, Nachladen, GC und fremde Last wurden nicht
isoliert. Die Produktionslogik bildet Medienzeit per Abrunden auf Frameindizes
ab. Bei 60-Hz-Callbacks können Jitter und deren Phasenlage deshalb zusätzlich
Wiederholungen und übersprungene Indizes verursachen. Eine genaue Zuordnung
jedes einzelnen Aussetzers benötigt weiteres Profiling.

WebKit liefert in dieser Sitzung Timer mit beobachteten 1-ms-Schritten.
17 ms alleine beweisen deshalb keinen Verstoß gegen 16,67 ms. Die Rohdaten
führen sowohl die unveränderten Überschreitungszahlen als auch Werte oberhalb
`16,67 ms + beobachtete Timerauflösung` auf. Die Spitzen von 40–50 ms und die
übersprungenen Bilder sind davon deutlich getrennt. Der strikte Budgettest
endet mit Exitcode 1 und darf aus einem guten Durchschnitt keinen Erfolg machen.

## Umfang des Nachweises

Gemessen werden echte `putImageData`-Übergaben und WebKit-Callbacks in der nativen
Tauri-App. Rendering, binäre IPC, begrenzter RAM-/Dateicache und der unveränderte
Produkt-Player sind enthalten. Die React-Editoroberfläche, physischer
Display-Scanout, GPU-Präsentation und andere Geräte sind nicht enthalten.
Auch ein bestandener endlicher Lauf wäre keine unbegrenzte Garantie für
beliebige Projekte. Die 60-FPS-Anforderung bleibt daher offen.

Das Benchmarkwerkzeug verändert keine Produktlogik und keine Nutzerprojekte.
Eine separate Engine-Sitzung lädt die Demo. Timer- und Canvas-Instrumentierung
existieren nur in diesem wegwerfbaren Messfenster. Die aktiven Timer,
Methoden-Wrapper, Listener und nativen Caches werden danach freigegeben.

## Wiederholen

```sh
# Eingefrorenes Messfrontend, separates Terminal:
bun scripts/serve-preview-benchmark.mjs --fps

# Vorher bauen, anschließend ohne parallele Builds messen:
cargo build --manifest-path src-tauri/Cargo.toml --example preview-benchmark
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?seconds=60' RAYON_NUM_THREADS=4 \
  src-tauri/target/debug/examples/preview-benchmark

# Nur der Dateicache (progressiv und vollständig vorbereitet):
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?seconds=60&mode=temporary' RAYON_NUM_THREADS=4 \
  src-tauri/target/debug/examples/preview-benchmark
```

`seconds` akzeptiert 5–600 Sekunden pro Fall. Standardmäßig laufen RAM und beide
Dateicache-Phasen je 60 Sekunden. Währenddessen keine eigenen Builds, Tests oder
Screenshots aufnehmen, die zusätzliche Arbeit erzeugen könnten.

Prüfungen: **13 gezielte Tests in zwei Dateien**, Typecheck und Production-Build
bestanden, eingefrorenes FPS-Frontend erfolgreich gebaut. Die bekannte Warnung
über Chunks größer als 500 kB bleibt. Rust-Prüfungen wurden nicht wiederholt,
da kein Rust-Code geändert wurde. Die vollständige Frontend-Testsuite wurde
für diese reine Messwerkzeug-Erweiterung nicht erneut ausgeführt.

Alle Messwerte und Sekundenfenster:
[playback-fps-results.json](playback-fps-results.json).
