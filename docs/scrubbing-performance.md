# Live-Scrubbing der Timeline

Stand: 22. Dezember 2026. Die Vorschau aktualisiert sich beim gedrückten linken
Mausknopf während des Ziehens. Beide Timeline-Ansichten verwenden denselben
Scrubber mit Pointer Capture. Mausbewegungen außerhalb des Reglers werden weiter
verarbeitet; Zeitpunkte werden auf gültige Kompositionsframes begrenzt.

Der Vorschaupfad verändert weder Projektzeit noch Auswahl oder Undo-Verlauf.
Er rendert nur das angeforderte Bild und überträgt rohe RGBA-Pixel über binäres
Tauri-IPC. Seit dem 22. Dezember 2026 zeichnet derselbe WebGL-Weg wie bei der
Wiedergabe (`frame-presenter`), ohne WebGL2 `putImageData`. Der Editor rendert nicht
für jedes Vorschaubild neu. Die unveränderten Ebenenzeilen sind während der lokalen
Zeitänderung ebenfalls wiederverwendbar. Erst beim Loslassen wird `time.set`
einmal ausgeführt. Das letzte Vorschaubild bleibt bis zum Editor-Update sichtbar.

Es gibt höchstens einen laufenden Renderauftrag und einen ersetzbaren nächsten
Zeitpunkt. Ein Frame-Callback fasst schnelle Eingaben zusammen. Acht kürzlich
verwendete Bilder bleiben im LRU-Cache (höchstens 28,2 MiB bei 960 × 960 Pixeln),
unabhängig von der Projektlänge. Inhaltsänderungen und Kompositionswechsel leeren
den Cache. Späte Antworten nach Abbruch, Commit oder Unmount werden verworfen.

## Alte Pipeline, Apple M3: Messung in der nativen WebView (2. November 2026)

**Historisch:** gemessen vor dem Wechsel auf WebGL und den größeren Worker-Pool
([Vorschau-Rendering](preview-performance.md)). Für den heutigen Stand gibt es noch
keine Messung.

Apple M3, 16 GiB RAM, optimierter Entwicklungsbuild des Renderers und
Produktionsbuild der React-Oberfläche. Animierte Full-HD-Demo, 30 fps,
Vorschaubilder mit 960 × 540 Pixeln. Pro Ansicht 240 Eingaben über Display-Callbacks
mit Richtungswechsel, zwei explizite Pixelsichtprüfungen und ein Burst von 100
Eingaben. Einschließlich echtem Editor, AppShell, Renderer, IPC und Canvas.

| Render-Worker | Ansicht | Median Eingabe → Canvas | P95 | Maximum | Burst-Aufträge |
| --- | --- | ---: | ---: | ---: | ---: |
| 4 | Ebenen | 16 ms | 28 ms | 49 ms | 1 |
| 4 | Spuren | 19 ms | 23 ms | 42 ms | 1 |
| 1 | Ebenen | 16 ms | 27 ms | 45 ms | 1 |
| 1 | Spuren | 19 ms | 33 ms | 191 ms | 1 |

Alle vier Fälle bestanden: Live-Bilder vor dem Loslassen, unveränderter
Editorzustand während des Ziehens, pixelgenaue Bilder bei 0,4 und 4,8 Sekunden,
pixelgenauer Abschluss bei 3,3 Sekunden und begrenzte Renderaufträge im Burst.
Das abschließende Editor-Update inklusive nächstem Display-Callback benötigte
38–63 ms. Die Eingabe-Bursts umgehen keine Produktionsmodule; nur die
Messinstrumentierung wird beim Bau des Harness ergänzt.

Die Zeiten beschreiben Canvas-Übernahmen nach synthetischen Input-Events,
nicht die physische Bildschirmausgabe. Im Test wurden während 240 Eingabe-Callbacks
je nach Ansicht/Lauf etwa 150–160 Live-Bilder gezeichnet; es ist kein Nachweis
konstanter 60 fps. Unter einem Worker trat ein Ausreißer von 191 ms auf.
Die Messung ist keine Zusage für beliebig aufwendige Projekte oder andere
Rechner. Rohdaten: [scrubbing-performance-results.json](scrubbing-performance-results.json).

## Interaktive und automatische Prüfungen

Zusätzlich echte Mausgesten in einer separaten Desktop-Sitzung:

- Linksklick halten, mehrere Sekunden ziehen und loslassen, in beiden Ansichten.
- Screenshot während des gehaltenen Drags: wechselndes Bild bereits bei
  5,267 Sekunden (Ebenen) bzw. 5,867 Sekunden (Spuren), danach korrekter Abschluss.
- Außerhalb der Zeitleiste nach links und unten weiterziehen: Capture bleibt
  erhalten und der Abschluss liegt bei Frame 0.
- Aktuelle Screenshots auf Abstände, Ausrichtung und Überlagerungen geprüft.

Frontend-Tests prüfen kontinuierliche Pointerbewegung ohne Loslassen,
Fremd-Pointer/rechte Maustaste, Tastatur, Fokusverlust, Escape, Pointer-Abbruch,
Commit ohne Zurückspringen, Latest-Request-Verhalten, Cache-Limit, Frame-Raster,
Fehlerbehandlung, Invalidierung, Unmount, Binärvalidierung und Zeichnen ohne
weitere Editor-Renders. Rust-Tests vergleichen die Pixel mit PNG-Referenzen
und prüfen unveränderte Projekt- und Undo-Daten sowie ungültige Eingaben.

## Wiederholen

Zuerst den Server starten, dann in einem zweiten Terminal (Git Bash, macOS oder Linux)
den Harness:

```sh
bun scripts/serve-preview-benchmark.mjs --scrub

L8_PREVIEW_BENCHMARK_URL=http://127.0.0.1:1422 cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark
RAYON_NUM_THREADS=1 L8_PREVIEW_BENCHMARK_URL=http://127.0.0.1:1422 cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark
```

Der Server friert die Frontend-Module für den Lauf ein und setzt Messpunkte in den
Quelltext. Passt eine Stelle nicht mehr, bricht er mit deren Dateinamen ab.
`?manual` in der URL öffnet die vollständige Oberfläche mit Demo ohne automatische
Eingaben; `?inspect` lässt das Fenster nach erfolgreicher Messung offen. Der native
Harness verwendet eine separate, wegwerfbare Engine-Sitzung.
