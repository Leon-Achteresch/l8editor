# Vorschau-Rendering

Die RAM-Vorschau wird als nativer Auftrag aus einem unveränderlichen Projektstand
vorbereitet. Der Auftrag läuft unabhängig von Fokus, Sichtbarkeit, JavaScript-
Timern und `requestAnimationFrame`. Bearbeitungen und manuelles Stoppen brechen
veraltete Aufträge ab; ein Fokuswechsel tut das nicht.

Rust überträgt RGBA-Pixel über einen binären Tauri-Channel, gebündelt in höchstens
16 Frames beziehungsweise 8 MiB pro Nachricht. Das Frontend hält `ImageData` und
zeichnet mit `putImageData`. PNG-Kompression, Base64, pro Frame ausgelöste
Renderbefehle, Bilddecoder und einzelne GPU-Bitmaps entfallen. Die gewählte
Auflösung und alle geplanten Frames bleiben erhalten; der bestehende
256-MiB-Pixelrahmen und die Begrenzung auf 20.000 Frames gelten weiterhin.
Verarbeitete Ebenen bleiben in einem eigenen, auf 128 MiB begrenzten Cache.
Dadurch kann ein abgebrochener Projektstand nach einer Bearbeitung oder einem
Purge keine alten Daten in den Cache des laufenden Editors zurückschreiben.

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

In einem separaten Terminal `bun run dev` starten. Der Benchmark öffnet eine
separate Tauri-App mit eigener, wegwerfbarer Engine-Sitzung. Er verändert keine
Nutzerprojekte und beendet sich nach der Messung. Während der Messung keine
Builds oder anderen Benchmarks parallel laufen lassen.

```sh
# Neuer interaktiver Entwicklungsbuild, einschließlich echter WebView/IPC/Canvas
cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Dieselbe Messung mit nur einem Rayon-Worker und ohne Engine-GPU-Compositor
RAYON_NUM_THREADS=1 cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Ursprüngliches Desktop-Abhängigkeitsprofil und ursprünglicher PNG-Weg
RAYON_NUM_THREADS=1 cargo run --manifest-path src-tauri/Cargo.toml --config scripts/preview-baseline.toml --example preview-benchmark -- --baseline

# Native Einzelmessungen: PNG, rohe Pixel, Pakete, Threadpools, Ebenenprofil
cargo test --manifest-path src-tauri/Cargo.toml --lib preview_throughput -- --ignored --nocapture

# Interaktive Prüfung in einer eigenen Desktop-Sitzung
cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark -- --inspect
```

`PREVIEW_WEBVIEW` enthält pro Fall die tatsächliche Größe, Framezahl,
`legacyMs` (ursprünglicher PNG/Base64/Bitmap-Weg), `nativeMs` (neue Vorbereitung),
`warmedNativeMs`, `bitmapMs` (verworfener Bitmap-Ansatz), `hiddenMs`,
`pixelPresentationMs` und `pixelMatch`. Für den Vergleich zum Ausgangszustand
`legacyMs` des ursprünglichen Profils durch `nativeMs` des neuen Profils teilen.
`speedupSameBuild` misst dagegen nur den Pipeline-Gewinn innerhalb desselben
bereits kompilierten Builds. Die Timer schließen die Vorbereitungsdauer bis zum
vollständigen Pixelspeicher ein, nicht die normale Abspieldauer des Videos.
Die alte Messschleife schließt die erzeugten Bitmaps sofort; sie misst den
Render-/PNG-/Base64-/Decoder-Weg, ohne zusätzlich 300 GPU-Bitmaps dauerhaft zu
belegen. Der neue Weg hält dagegen den vollständigen RAM-Pixelspeicher.

## Ergebnis vom 1. November 2026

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
