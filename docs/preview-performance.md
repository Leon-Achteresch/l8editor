# Vorschau-Rendering

Die konstante Bildrate wird getrennt von der Startzeit geprüft. Der aktuelle
[60-FPS-Dauerlauf](playback-fps.md) zeigt Aussetzer; eine dauerhafte
60-FPS-Garantie ist damit noch nicht erfüllt.

Die Wiedergabe beginnt mit dem ersten fertigen Startbild. Der übrige Bereich wird
als nativer Auftrag aus einem unveränderlichen Projektstand weiter vorbereitet.
Der gewählte Startframe kommt zuerst, auch bei einem Start mitten im Bereich.
Die ersten vier Pakete werden sofort übertragen, danach wird gebündelt.
Der Auftrag läuft unabhängig von Fokus, Sichtbarkeit, JavaScript-Timern und
`requestAnimationFrame`. Bearbeitungen und manuelles Stoppen brechen veraltete
Aufträge ab; ein Fokuswechsel tut das nicht. Ein vollständiger Cache wird beim
erneuten Start wiederverwendet. Ein abgebrochener Teilcache wird verworfen.

Fehlt ein Folgeframe noch, hält der Player das letzte Bild und die Medienzeit an.
Er setzt fort, sobald die Daten da sind. Verzögerte Bildschirm-Callbacks nach
einem Fokuswechsel verwenden weiterhin die Medienzeit; beim Zurückkehren kann
der Player direkt zum passenden bereits gerenderten Bild springen.

Der Live-Channel überträgt RGBA-Pixel binär, gebündelt in höchstens
16 Frames beziehungsweise 8 MiB pro Nachricht. Das Frontend zeichnet mit
`putImageData`. Die Ausgabe erreicht **1920 × 1080**, unabhängig von der Länge
des Bereichs. Explizit gewählte kleinere Auflösungen bleiben erhalten. Die
längste Seite ist auf 1920 und die Fläche auf 1920 × 1080 Pixel begrenzt; andere
Seitenverhältnisse werden proportional angepasst.

Bis zu 256 MiB roher Pixel bleibt der Bereich im RAM. Größere Bereiche landen
in einer nativen temporären Datei mit höchstens 4 GiB tatsächlichen Paketdaten.
Die ersten vier Frames werden direkt übertragen. Anschließend erhält die
WebView kleine Fertigmeldungen und lädt nur den aktuellen und nächsten Block
mit jeweils höchstens acht Frames. Jeder Block beginnt unabhängig von früheren
Blöcken mit einem Vollbild; die Antwort bleibt unter 64 MiB. Fertige Blöcke
werden sofort gemeldet. Lesen und Schreiben haben getrennte Dateizeiger;
das Rendern wartet auf keine
WebView-Bestätigung. Die Blockdaten kommen ebenfalls über binäre Channels,
damit große Antworten auf macOS nicht zu JSON-Zahlenlisten werden.

Der Frontend-Cache hält höchstens zwei geladene Blöcke, also maximal 128 MiB
Paketdaten. Arbeitsbild, laufende Übertragungen, Renderer, Ebenencache und
JavaScript-Objekte benötigen zusätzlichen Speicher. Das ist keine Obergrenze
für den gesamten Prozess. Ein Neustart lädt fehlende Startbilder aus der Datei;
Lesefehler werden dem Player gemeldet. Der Fortschritt zählt alle vorbereiteten
Frames, auch wenn ihre Pixel gerade nicht im RAM liegen. Verwerfen, Abbruch,
Bearbeitung und reguläres Beenden geben die temporäre Datei frei. Die
Beenden-Behandlung schließt die Datei ausdrücklich, auch wenn noch ein
Render-Worker auf den Cache verweist. Ein voller Datenträger oder Cache führt
zu einer Fehlermeldung.

Ab 64 Frames speichert und überträgt die RAM-Pipeline verlustfrei nur
die geänderten Zeilenbereiche zwischen Vollbildern. Spätestens nach 32 kodierten
Frames folgt ein neues Vollbild. Die Dateivariante verwendet diese Kodierung
auch bei kürzeren Bereichen mit acht Frames pro unabhängigem Block.
Bei zu großen Änderungen bleibt das rohe
Vollbild günstiger und wird direkt verwendet. Beim Abspielen werden die Pixel
in einem einzigen Arbeitsbild rekonstruiert; Sprünge und Schleifen beginnen beim
passenden Vollbild. Die gespeicherten Quellen werden dabei nicht verändert.
PNG-Kompression, Base64, pro Frame ausgelöste
Renderbefehle, Bilddecoder und einzelne GPU-Bitmaps entfallen. Die gewählte
Auflösung und alle geplanten Frames bleiben innerhalb der genannten Grenzen
erhalten. Ein Auftrag umfasst weiterhin höchstens 20.000 Frames.
Verarbeitete Ebenen bleiben in einem eigenen, auf 128 MiB begrenzten Cache.
Dadurch kann ein abgebrochener Projektstand nach einer Bearbeitung oder einem
Purge keine alten Daten in den Cache des laufenden Editors zurückschreiben.
Ein eigener Rayon-Pool mit standardmäßig höchstens vier Workern begrenzt die
Renderparallelität. Pro Schritt sind höchstens vier neue Frames gleichzeitig
in Arbeit. `RAYON_NUM_THREADS` überschreibt die Workerzahl für reproduzierbare
Prüfungen. Auf macOS sind diese Worker als nutzerinitiierte Arbeit eingeordnet;
eine auf den Auftrag begrenzte `NSProcessInfo`-Aktivität hält die Arbeit auch im
verdeckten Fenster aktiv und erlaubt weiterhin Systemschlaf. Der UI-Fortschritt
wird höchstens alle 100 ms aktualisiert; der Abschluss wird sofort gemeldet.

Nachweislich konstante 2D-Solid-/Text-Kompositionen übertragen Folgebilder als
Referenzen auf vorhandene Pixel. Ein-/Aus-Punkte bilden getrennte Zustände.
Keyframes, Expressions, Effekte, Textanimatoren, Motion Blur, Proxies, Medien,
Shapes, Precomps und unbekannte Quellen schließen diese Abkürzung aus. Der normale
Renderer bleibt für diese Fälle unverändert zuständig.

Der Desktop ist ein eigener Cargo-Workspace. Deshalb muss sein Manifest die
Optimierung der Engine-Abhängigkeiten selbst einstellen. Die vorherigen
Workspace-Einstellungen der eingebetteten Engine wurden beim Desktop-Build nicht
übernommen. Zusätzlich sind die vollständigen Pixel-Invariantenprüfungen nach
jeder Ebene im interaktiven Entwicklungsbuild deaktiviert. Im Rust-Testprofil
bleiben sie aktiv. Release-Builds waren bereits optimiert; ihr zusätzlicher
Gewinn ist deshalb gesondert zu betrachten.

## Messung wiederholen

Der Benchmark öffnet eine
separate Tauri-App mit eigener, wegwerfbarer Engine-Sitzung. Er verändert keine
Nutzerprojekte und beendet sich nach der Messung. Ein eingefrorenes Frontend
verhindert, dass parallele Quellcodeänderungen einen Lauf durch HMR neu starten.
Während der Messung keine eigenen Builds oder anderen Benchmarks parallel laufen
lassen.

```sh
# In einem separaten Terminal: eingefrorenes Benchmark-Frontend
bun scripts/serve-preview-benchmark.mjs

# Echte WebView/IPC/Player/Canvas; 500-ms-Budget für den Wiedergabestart
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?nativeOnly&fullHd' RAYON_NUM_THREADS=1 \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Derselbe Full-HD-Lauf mit vier Workern
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?nativeOnly&fullHd' RAYON_NUM_THREADS=4 \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# macOS: fertiges Binary mit reduzierter Prozesspriorität, ohne parallelen Build
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?nativeOnly&fullHd' RAYON_NUM_THREADS=1 \
  /usr/sbin/taskpolicy -c utility src-tauri/target/debug/examples/preview-benchmark

# Zusätzlich den alten PNG-Weg vergleichen
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/' \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Alternativ mit laufendem `bun run dev`
cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Dieselbe Messung mit nur einem Rayon-Worker und ohne Engine-GPU-Compositor
RAYON_NUM_THREADS=1 cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Ursprüngliches Desktop-Abhängigkeitsprofil und ursprünglicher PNG-Weg
RAYON_NUM_THREADS=1 cargo run --manifest-path src-tauri/Cargo.toml --config scripts/preview-baseline.toml --example preview-benchmark -- --baseline

# Native Einzelmessungen: PNG, rohe Pixel, Pakete, Threadpools, Ebenenprofil
cargo test --manifest-path src-tauri/Cargo.toml --lib preview_throughput -- --ignored --nocapture
RAYON_NUM_THREADS=1 cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark -- --profile-native

# Interaktive Prüfung in einer eigenen Desktop-Sitzung
cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark -- --inspect
```

`PREVIEW_WEBVIEW` enthält pro Fall die tatsächliche Größe, Framezahl,
`legacyMs` (ursprünglicher PNG/Base64/Bitmap-Weg), `nativeMs` (neue Vorbereitung),
`warmedNativeMs`, `bitmapMs` (verworfener Bitmap-Ansatz), `hiddenMs`,
`pixelPresentationMs` und `pixelMatch`. `startupMs`, `warmedStartupMs` und
`hiddenStartupMs` messen zusätzlich den echten Playerstart einschließlich
Settings-IPC und erstem Canvas-Bild. `cachedStartupMs` enthält außerdem den
Neustart aus dem fertigen Cache nach einem Sprung, einschließlich des Nachladens
eines ausgelagerten Startblocks. `framesAtStart` und `completedFrames` zeigen
den frühen Start und den nachträglichen Abschluss. Gemessen werden Startframes
0 und 270; das Budget gilt auch mit ausgeblendetem Fenster. `budgetPassed`
verlangt höchstens 500 ms Startzeit, alle geplanten Frames, identische geprüfte
Pixel und erfolgreichen Hintergrundabschluss. Bei einem Verstoß endet der
Benchmark mit Exitcode 1. `fullHd` verlangt zusätzlich exakt 1920 × 1080 in allen
animierten Fällen. `cacheMode` unterscheidet RAM und temporäre Datei.
`storedPixelBytes` zählt die zum Messzeitpunkt im Frontend gehaltenen Pixel
beziehungsweise Zeilenänderungen ohne Paket-Metadaten. Bei Dateicaches ist das
ein Ausschnitt; der Wert misst weder die ganze Datei noch den gesamten
Prozessspeicher.
Für den Vergleich zum Ausgangszustand
`legacyMs` des ursprünglichen Profils durch `nativeMs` des neuen Profils teilen.
`speedupSameBuild` misst dagegen nur den Pipeline-Gewinn innerhalb desselben
bereits kompilierten Builds. Die `nativeMs`-Timer schließen weiterhin die
Vorbereitungsdauer bis zum vollständigen Cache ein. Diese Dauer darf beim
Sofortstart länger als 500 ms sein; die Wiedergabe läuft währenddessen bereits.
Keiner der Timer misst die normale Abspieldauer des Videos.
Die alte Messschleife schließt die erzeugten Bitmaps sofort; sie misst den
Render-/PNG-/Base64-/Decoder-Weg, ohne zusätzlich 300 GPU-Bitmaps dauerhaft zu
belegen. Der damalige neue Weg hielt dagegen den vollständigen RAM-Pixelspeicher;
die aktuelle Variante hält Vollbilder und verlustfreie Zeilenänderungen.

## Full HD: 500-ms-Ziel (1. November 2026)

Die abschließenden drei WebView-Läufe verwenden durchgehend **1920 × 1080**.
Auf einem Apple M3 mit 8 logischen CPUs und 16 GiB RAM unter macOS 27.0.1
beginnen **30 neue Wiedergaben nach 15–68 ms**. Neun zusätzliche Neustarts
aus fertigen Caches benötigen **2–19 ms**, einschließlich des Nachladens
ausgelagerter Startbilder. Alle Budgetprüfungen und alle neun vollständigen
animierten Hintergrundläufe bestehen. Andere Nutzeranwendungen bleiben offen;
eigene Builds und Benchmarks laufen während der Messung nicht parallel.

Schlechtester neuer Wiedergabestart je Fall, jeweils erster Start / Wiederholung /
unsichtbares Fenster; alle Größen sind 1920 × 1080:

| Bereich | Startframe | 1 Worker | 4 Worker | 1 Worker, Utility-Priorität |
| --- | ---: | ---: | ---: | ---: |
| 30 animierte Frames | 0 | 42 ms | 25 ms | 40 ms |
| 300 animierte Frames | 0 | 41 ms | 37 ms | 51 ms |
| 300 animierte Frames | 270 | 54 ms | 33 ms | 68 ms |
| 300 statische Frames | 0 | 15 ms | 15 ms | 18 ms |

Die Wiedergabe beginnt jeweils nach einem empfangenen Frame. Anschließend
werden alle geplanten Frames vorbereitet. Der vollständige animierte
300-Frame-Bereich benötigt mit einem Worker 5,78–6,10 s, mit vier Workern
2,31–2,53 s und unter Utility-Priorität 6,61–7,69 s. Die Wiedergabe läuft in
dieser Zeit bereits. Die 300 rohen Full-HD-Frames würden allein 2,32 GiB
beanspruchen; die neue Pipeline lädt ihre Pixel blockweise aus der Datei.
Alle geprüften Canvas-/PNG-Pixel stimmen überein, auch nach Sprüngen und
Nachladen aus dem Dateicache. Die Utility-Priorität begrenzt die Prozesspriorität;
sie simuliert keine langsamere CPU.

Die Desktop-Sichtprüfung zeigt Wiedergabe bei unvollständigem Fortschritt und
später den fertigen Cache. Der native Dateikopf bestätigt 1920 × 1080 auch beim
Start mitten im Bereich. Nach Stoppen, Sprung zum Anfang und Neustart wird
dieselbe Datei wiederverwendet. Beim regulären Beenden verschwindet die
964.580.324 Byte große Prüfdatei vollständig. Tests sichern zusätzlich das
Freigeben bei noch laufenden Workern, Lese-/Schreibfehler, unabhängige Blöcke,
begrenzte parallele Lesezugriffe, Abbruch und Cache-Invalidierung ab.

Prüfungen: `bun run typecheck`, `bun run test --maxWorkers=2` (397 Tests in
92 Dateien), `bun run build`, `cargo test --manifest-path src-tauri/Cargo.toml
--lib` (40 Tests) und der Build des nativen Benchmark-Beispiels bestehen.
Drei optionale Rust-Profilingtests bleiben ignoriert. Physische Low-End-PCs und
Windows/Linux wurden nicht geprüft; diese Messungen garantieren keine 500 ms
für beliebig aufwendige Projekte auf jeder Hardware.

Die vollständigen Rohdaten und Bedingungen stehen in
[`preview-fullhd-performance-results.json`](preview-fullhd-performance-results.json).

## Frühere Sofortstart-Messung unter Full HD (1. November 2026)

Das präzisierte Ziel ist der Wiedergabestart innerhalb von 500 ms; der Rest
rendert im Hintergrund. Drei getrennte WebView-Läufe auf einem Apple M3 mit
8 logischen CPUs und 16 GiB RAM ergaben **39 Starts zwischen 5 und 115 ms**.
Zwei Läufe waren auf einen Render-Worker begrenzt, einer auf vier. Alle drei
Budgetprüfungen und alle zwölf vollständigen Hintergrundläufe bestanden.
Andere Anwendungen und fremde Builds liefen auf dem Rechner weiter; während
der Messungen wurden keine eigenen Builds oder Benchmarks parallel gestartet.

Schlechtester Start aus jeweils sechs Messungen mit **einem Worker**
(zwei Läufe, jeweils erster Start / Wiederholung / unsichtbares Fenster):

| Bereich | Startframe | Schlechtester Start | Davon unsichtbar |
| --- | ---: | ---: | ---: |
| 30 Frames, 320 × 180 | 0 | 46 ms | 24 ms |
| 30 Frames, 640 × 360 | 0 | 115 ms | 18 ms |
| 300 Frames, 630 × 354 | 0 | 24 ms | 24 ms |
| 300 Frames, 630 × 354 | 270 | 38 ms | 20 ms |

Die Wiedergabe begann jeweils nach einem empfangenen Frame. Alle geplanten
Frames trafen anschließend ein. Der vollständige animierte 300-Frame-Cache
benötigte mit einem Worker 1,53–3,31 s, mit vier Workern 648–710 ms; die
Wiedergabe lief währenddessen bereits. Die langen Bereiche halten 85,2–86,0 MiB
an Pixeldaten statt 255,2 MiB roher Vollbilder. Diese Größen enthalten keine
JavaScript-Objekte und Paket-Metadaten. Pixelvergleiche mit dem PNG-Renderer
und zurückgelesenen Canvas-Bildern waren erfolgreich, auch nach Sprüngen in
den gespeicherten Änderungen.

Die Rohdaten und Bedingungen stehen in
[`preview-startup-performance-results.json`](preview-startup-performance-results.json).
Die Desktop-Sichtprüfung zeigte die laufende Wiedergabe bei noch unvollständiger
Fortschrittsanzeige und später den vollständigen Cache ohne Unterbrechung.
Ein dabei gefundener Klick-Event-Fehler des Play-Buttons ist ebenfalls behoben
und durch einen Regressionstest abgesichert.

Ein begrenzter Workerpool ersetzt keinen Test auf einem physischen Low-End-PC.
Windows/Linux, langsamere CPUs, sehr wenig RAM und beliebig aufwendige Projekte
sind mit diesen Messungen nicht pauschal abgedeckt.

## Frühere Messung der vollständigen Vorbereitung (1. November 2026)

Mac mit 8 logischen CPUs und 16 GiB RAM, Renderparallelität für beide Builds
auf **einen Worker** begrenzt, kein Engine-GPU-Compositor. Identische Demo,
Framezahlen und Ausgabegrößen. Jeder Fall beginnt mit geleertem Ebenencache.

| Animierter Bereich | Ausgangszustand | Neuer Weg | Beschleunigung |
| --- | ---: | ---: | ---: |
| 30 Frames, 320 × 180 | 2.801 ms | 36 ms | 77,8× |
| 30 Frames, 640 × 360 | 5.882 ms | 77 ms | 76,4× |
| 300 Frames, 630 × 354 | 74.705 ms | 989 ms | 75,5× |

Der vollständige 300-Frame-Bereich war auch mit ausgeblendetem Fenster nach
1.085 ms vorbereitet. Alle drei Hintergrundläufe und alle Canvas-Pixelvergleiche
waren erfolgreich. Die isolierte Wiederholung ergab 30 / 76 / 1.093 ms für die
drei Fälle, entsprechend 93,4× / 77,4× / 68,3× gegenüber der Ausgangsmessung.
Auch dabei waren alle Hintergrund- und Pixelprüfungen erfolgreich.
Innerhalb des bereits optimierten Builds beschleunigt die
neue Pipeline diese Fälle um 3,7–17,8×; die zusätzlichen Gewinne gegenüber dem
Ausgangszustand stammen aus der korrigierten Entwicklungsbuild-Konfiguration.
Die statische 300-Frame-Komposition benötigt einen gemeinsamen Pixelspeicher
statt 300 separater Bilder (4 ms Vorbereitung; gleicher Build mit altem Weg:
1.177 ms).

Die vollständigen Rohdaten liegen in
[`preview-performance-results.json`](preview-performance-results.json).

Der Hintergrundtest blendet das Fenster vor dem Auftrag aus. Erst nach Empfang
aller Pixel fragt der native Benchmark die Sichtbarkeit ab und zeigt das Fenster
wieder. `completedWhileHidden` bestätigt also einen vollständig unsichtbaren
Durchlauf, unabhängig von dessen Dauer.

## Prüfungen und Grenzen

Rust-Tests vergleichen die nativen Pixel mit dem bisherigen PNG-Renderer, auch
an weit auseinanderliegenden Zeitpunkten der animierten Demo. Weitere Tests
prüfen Projekt-/Undo-Isolation, Ein-/Aus-Punkte, konservative Wiederverwendung,
Auftragswechsel, frühe/späte Abbrüche, Eingaben, Paketgrößen und Speichergrenzen.
Frontend-Tests prüfen Paketvalidierung, gemeinsam genutzte Pixel, Fortschritt,
Fehler, Cache-Invalidierung und Wiedergabe samt verzögerten Hintergrund-Callbacks.
Der WebView-Benchmark liest zusätzlich die dargestellten Canvas-Pixel zurück.
Die interaktive Desktop-Prüfung zeigte korrekte Wiedergabe, Fortschritt und
Timeline-Synchronisierung; auch im nicht fokussierten Fenster liefen die Bilder
weiter. Screenshots bei 2,736 und 7,374 Sekunden wurden visuell geprüft.

Ein einzelner Rayon-Worker simuliert eingeschränkte Renderparallelität. Er
simuliert weder einen langsameren Prozessor noch wenig RAM oder sämtliche
Grafiktreiber. Messungen auf diesem Mac sind keine pauschale 50×-Garantie für
beliebige Projekte, Windows/Linux oder physische Low-End-PCs. Die native
Vorbereitung benötigt keinen Engine-GPU-Compositor. Die
[Tauri-Hintergrundeinstellung](https://v2.tauri.app/reference/config/#windowconfig)
ist ergänzend deaktiviert; die native Produktion hängt nicht von ihrer
plattformabhängigen Unterstützung ab.
