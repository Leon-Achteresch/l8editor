# Vorschau-Rendering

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

Rust überträgt RGBA-Pixel über einen binären Tauri-Channel, gebündelt in höchstens
16 Frames beziehungsweise 8 MiB pro Nachricht. Das Frontend zeichnet mit
`putImageData`. Ab 64 Frames speichert und überträgt die Pipeline verlustfrei nur
die geänderten Zeilenbereiche zwischen Vollbildern. Spätestens nach 32 kodierten
Frames folgt ein neues Vollbild. Bei zu großen Änderungen bleibt das rohe
Vollbild günstiger und wird direkt verwendet. Beim Abspielen werden die Pixel
in einem einzigen Arbeitsbild rekonstruiert; Sprünge und Schleifen beginnen beim
passenden Vollbild. Die gespeicherten Quellen werden dabei nicht verändert.
PNG-Kompression, Base64, pro Frame ausgelöste
Renderbefehle, Bilddecoder und einzelne GPU-Bitmaps entfallen. Die gewählte
Auflösung und alle geplanten Frames bleiben erhalten; der bestehende
256-MiB-Pixelrahmen und die Begrenzung auf 20.000 Frames gelten weiterhin.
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
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?nativeOnly' RAYON_NUM_THREADS=1 \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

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
Settings-IPC und erstem Canvas-Bild. `framesAtStart` und `completedFrames` zeigen
den frühen Start und den nachträglichen Abschluss. Gemessen werden Startframes
0 und 270; das Budget gilt auch mit ausgeblendetem Fenster. `budgetPassed`
verlangt höchstens 500 ms Startzeit, alle geplanten Frames, identische geprüfte
Pixel und erfolgreichen Hintergrundabschluss. Bei einem Verstoß endet der
Benchmark mit Exitcode 1. `storedPixelBytes` zählt die tatsächlich gespeicherten
Pixel beziehungsweise Zeilenänderungen ohne Paket-Metadaten.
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

## Sofortstart: 500-ms-Ziel (1. November 2026)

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
