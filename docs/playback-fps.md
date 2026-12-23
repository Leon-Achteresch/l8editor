# Wiedergabe in Projekt-FPS: Aufbau und Messung

Die Vorschau rendert den Bereich zuerst in einen Cache und spielt ihn dann in der
Bildrate des Projekts ab. Die Wiedergabe beginnt, sobald der Rest nachweislich
schneller fertig wird, als er gebraucht wird. Ein grüner Balken im Zeitlineal zeigt
die fertigen Frames.

## Aufbau

1. **Vorrendern:** Play schickt einen Auftrag mit einem festen Projektstand an die
   Engine. Eigene Worker rendern ab dem gewählten Startbild. Jedes fertige Bild landet
   einzeln und verlustfrei gepackt in einem Cache auf der Festplatte. Sein Schlüssel
   hängt nur vom sichtbaren Inhalt ab, deshalb rendert eine Bearbeitung nur die Bilder
   neu, die sie verändert.
2. **Start:** Die Wiedergabe wartet, bis der Rest bei der gemessenen Rendergeschwindigkeit
   rechtzeitig fertig wird. Bis dahin zeigt der Viewer Fortschritt und Restzeit.
3. **Bild:** Unter Windows entpackt die App die nächsten Bilder direkt in einen
   Speicher, den sie mit der WebView teilt. WebGL zeichnet daraus und lädt das nächste
   Bild schon vorab auf die Grafikkarte.
4. **Takt:** Hat das Projekt Ton, gibt er die Zeit vor, sonst die Systemuhr. Kommt ein
   fertiges Bild zu spät, wird es ausgelassen. Fehlt es noch, pausiert die Wiedergabe
   und läuft danach von selbst weiter.
5. **Ziehen:** Beim Verschieben, Skalieren und Drehen liegen Hintergrund, bewegte Ebenen
   und Vordergrund als Texturen bereit. WebGL setzt sie bei jeder Mausbewegung neu
   zusammen, die Engine rendert erst wieder beim Loslassen.

Einzelheiten, Grenzen und die alten Messwerte: [Vorschau-Rendering](preview-performance.md).

## Vorher (22. Dezember 2026, Commit 483266f)

Windows 11, WebView2 159, i9-12900 (24 Threads), Intel UHD 770, 32 GB RAM. Echte App,
Dev-Build, Demo mit 1920 × 1080, Auflösung „Voll“, 10 s Bereich in Schleife. Auf dem
Rechner liefen parallel andere Builds.

| Projekt | Phase | Bilder/s | P95 Abstand | Größter Abstand |
| --- | --- | ---: | ---: | ---: |
| Demo, 30 FPS | während des Renderns | 7,9 | 325 ms | 9.612 ms |
| Demo, 30 FPS | fertiger Cache | 20,0 | 197 ms | 343 ms |
| Demo, 60 FPS | fertiger Cache, ohne Taktbremse | 23,6 | 253 ms | 464 ms |
| 1080p-Video, 7 bewegte Ebenen, Bewegungsunschärfe | während des Renderns | 3,1 | 2.180 ms | 3.337 ms |
| wie oben, dazu Einstellungsebene mit Kurven, Glow, Unschärfe | während des Renderns | 2,7 | 2.421 ms | 2.800 ms |

Getrennt gemessen für die Demo:

| Anteil | Wert | Folge |
| --- | ---: | --- |
| Rendern, vier Worker | 13,5 bis 25,8 FPS | zu langsam für Echtzeit |
| IPC je Block mit acht Frames | 98 ms Befehl + 335 ms Channel-Abruf | höchstens rund 19 FPS, auch mit fertigem Cache |
| `putImageData` | 1,6 ms, höchstens 9 ms | kein Engpass |

Ziehen einer Ebene im Viewer: P95 Bildabstand 79 ms (Demo) und 83 ms (Video).

## Nachher (23. Dezember 2026)

Derselbe Rechner, Release-Build ohne LTO, 1920 × 1080, Auflösung „Voll“, je 60 s in
Schleife. „Erst“ heißt leerer Cache, „Cache“ heißt fertig vorgerendert. Nebenher lief im
Mittel rund 30 % fremde CPU-Last.

| Projekt | FPS | Pünktlich erst / Cache | Ausgelassen | Größter Abstand | Start erst / Cache |
| --- | ---: | ---: | ---: | ---: | ---: |
| Demo | 24 | 100 / 100 % | 0 / 0 | 58 ms | 0,4 / 0,1 s |
| Demo | 29,97 | 100 / 100 % | 0 / 0 | 41 ms | 0,4 / 0,1 s |
| Demo | 30 | 100 / 100 % | 0 / 0 | 40 ms | 0,7 / 0,4 s |
| Demo | 60 | 92,3 / 92,4 % | 277 / 272 | 27 ms | 0,6 / 0,2 s |
| Video, 7 bewegte Ebenen | 24 | 99,1 / 100 % | 12 / 0 | 562 ms | 3,2 / 0,2 s |
| Video, 7 bewegte Ebenen | 29,97 | 99,9 / 100 % | 0 / 0 | 55 ms | 5,0 / 0,4 s |
| Video, 7 bewegte Ebenen | 30 | 99,1 / 100 % | 16 / 0 | 579 ms | 3,8 / 0,6 s |
| Video, 7 bewegte Ebenen | 60 | 91,1 / 91,4 % | 320 / 307 | 23 ms | 10,3 / 0,2 s |

Die Abweichung zum normal gerenderten Einzelbild war in jedem Vergleich 0 von 255.

**Zwei Ziele sind auf diesem Rechner nicht erreicht:**

1. **60 FPS liegen unter 99 %.** Die Sitzung hatte keinen aktiven Monitor, die WebView
   zeichnete nur mit rund 55 Hz. Mehr als etwa 92 % sind damit nicht möglich. Es erschien
   in jedem Bildschirmtakt ein neues Bild.
2. **Zwei von 16 Läufen hatten einen Hänger von knapp 0,6 s.** Er kommt nicht aus der App:
   Eine leere Testseite mit einer einzigen WebGL-Fläche stockte in derselben WebView 6- bis
   7-mal in 100 s für je rund 500 ms. Ob Grafiktreiber oder Sitzung die Ursache ist, ist
   offen.

## Wiederholen

Die Skripte steuern die laufende App über die Entwicklerschnittstelle von WebView2 und
gehen deshalb nur unter Windows. **Sie ersetzen das geöffnete Projekt ohne Nachfrage.**
Nur in einer eigenen App-Instanz ohne ungespeicherte Arbeit starten. Das Fenster muss
sichtbar bleiben; Builds und andere Tests währenddessen anhalten.

1. App mit offener Schnittstelle starten (Git Bash):

   ```sh
   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9231 bun run tauri dev
   ```

   In PowerShell zuerst
   `$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9231"` setzen,
   dann `bun run tauri dev`.

2. In einem zweiten Terminal messen:

   ```sh
   bun scripts/preview-pacing.mjs --port 9231 --out vorher.json
   bun scripts/drag-pacing.mjs --port 9231 --out ziehen-vorher.json
   ```

3. Nach einer Änderung vergleichen:

   ```sh
   bun scripts/preview-pacing.mjs --port 9231 --compare vorher.json
   bun scripts/drag-pacing.mjs --port 9231 --compare ziehen-vorher.json
   ```

Für eine Abnahme länger und mit schwereren Projekten messen. `real` hat sieben bewegte
Ebenen mit Bewegungsunschärfe, `heavy` zusätzlich eine Einstellungsebene mit Kurven,
Glow und Unschärfe. `--clip` legt ein Video darunter:

```sh
bun scripts/preview-pacing.mjs --port 9231 --project demo,real,heavy --clip C:/Pfad/zum/video.mp4 --seconds 30
```

| Exitcode | Bedeutung |
| ---: | --- |
| 0 | Alle Fälle im Budget |
| 1 | Verstoß, Fehler oder deutlich schlechter als die Vergleichsdatei |
| 2 | Kein Verstoß, aber der Bildschirm ist zu langsam für die Vorgabe. Beim Ziehen heißt das: höchstens 1 ms über seinem P95 in Ruhe |

| Prüfung | Vorgabe | Option |
| --- | --- | --- |
| Pünktliche Bilder | mindestens 99 % | `--on-time` |
| Hänger über 250 ms, ab 0,5 s nach dem ersten Bild | 0 | `--hangs` |
| Abweichung von der Referenz, drei Bilder je Projekt | 0 von 255 | `--pixels` |
| Start aus fertigem Cache | nur Anzeige | `--restart <ms>` |
| Ziehen: P95 der Bildabstände | 17 ms plus Timerauflösung | `--p95` |
| Ziehen: Endlage wie zuletzt gezeigt, ein Undo-Schritt | immer | – |

Pünktlich heißt: höchstens 5 ms vor und spätestens einen Bildschirmtakt plus 1 ms nach
dem Sollzeitpunkt gezeichnet. Die 5 ms nutzt der Player absichtlich, damit Bilder gleich
lang stehen. Ausgelassene Bilder zählen als unpünktlich. Jeder Fall läuft zweimal: mit
leerem Cache ab dem ersten Bild und mit fertigem Cache drei Sekunden vor dem Ende, damit
der Schleifensprung enthalten ist. Gemessen werden die Zeichenbefehle in der WebView,
nicht das Licht am Bildschirm.

Der reine Renderdurchsatz der CPU, ohne App und Anzeige:

```sh
cargo run --release --manifest-path src-tauri/engine/Cargo.toml -p l8engine-host --example render-throughput -- --kinds=demo,real --workers=4,10,16,22
```

## Entscheidung: Rendern auf der CPU

Auf der Intel UHD 770 rendert der GPU-Pfad der Engine langsamer als die CPU:

| Projekt, 1920 × 1080 | GPU | CPU |
| --- | --- | --- |
| Demo | 14,8 / 24,6 / 32,1 FPS bei 1 / 2 / 4 gleichzeitigen Frames | 43,8 / 83,4 / 72,1 / 114,0 FPS bei 4 / 10 / 16 / 22 Workern |
| Video mit sieben bewegten Ebenen | 3,1 FPS | 5,1 / 10,9 / 15,2 / 14,4 FPS bei 4 / 10 / 16 / 22 Workern |

Die Vorschau nutzt deshalb weiter die CPU mit höchstens 16 Workern (D50 im
[Entscheidungslog](product/decisions.md)). `render-throughput` misst nur die CPU; der
GPU-Vergleich vom 22. Dezember 2026 war einmalig. Auf Rechnern mit eigener Grafikkarte
kann er anders ausgehen und ist dort nicht gemessen.

## Verweise

- [Vorschau-Rendering](preview-performance.md): Technik, Grenzen, Messwerte der alten Pipeline
- [Live-Scrubbing](scrubbing-performance.md) und [Reaktionszeiten im Editor](editor-performance.md)
- Auswertung: `scripts/lib/pacing-metrics.mjs`, Testprojekte: `scripts/lib/pacing-projects.mjs`
