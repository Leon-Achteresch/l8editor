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
Mittel rund 30 % fremde CPU-Last, kurzzeitig bis 97 %.

| Projekt | FPS | Pünktlich erst / Cache | Ausgelassen | Größter Abstand | Start erst / Cache |
| --- | ---: | ---: | ---: | ---: | ---: |
| Demo | 24 | 100 / 100 % | 0 / 0 | 58 ms | 0,4 / 0,1 s |
| Demo | 29,97 | 100 / 100 % | 0 / 0 | 41 ms | 0,4 / 0,1 s |
| Demo | 30 | 100 / 100 % | 0 / 0 | 40 ms | 0,7 / 0,4 s |
| Demo | 60 | 92,3 / 92,4 % | 277 / 272 | 27 ms | 0,6 / 0,2 s |
| Video, 7 bewegte Ebenen | 24 | 100 / 100 % | 0 / 0 | 57 ms | 7,8 / 1,0 s |
| Video, 7 bewegte Ebenen | 29,97 | 100 / 100 % | 0 / 0 | 39 ms | 5,0 / 0,4 s |
| Video, 7 bewegte Ebenen | 30 | 98,55 / 100 % | 16 / 0 | 565 ms | 4,4 / 0,4 s |
| Video, 7 bewegte Ebenen | 60 | 91,0 / 91,4 % | 320 / 308 | 29 ms | 12,7 / 0,4 s |
| `heavy`, 20 s | 30 | 100 / 100 % | 0 / 0 | 40 ms | 10,8 / 0,2 s |

Die Abweichung zum normal gerenderten Einzelbild war in jedem Vergleich 0 von 255.

Die Startzeiten gelten für den Stand vor der Verbesserung im nächsten Abschnitt. Die
Zeilen mit Video und `heavy` stammen vom Render-Motor aus `52385d9a`, alle übrigen
Werte von `a71fde36`. Mit `a71fde36` kam das Videoprojekt bei 24, 29,97 und 30 FPS auf 99,1,
99,9 und 99,1 % beim ersten Abspielen und startete nach 3,2, 5,0 und 3,8 s. Der Unterschied
liegt in der Streuung durch die Fremdlast. Vor dem schnelleren Render-Motor dauerte der
erste Start im Dev-Build 16 bis 20 s.

### Start ohne Cache

Videoprojekt mit 7 bewegten Ebenen, 1920 × 1080, „Voll“, leerer Cache. Median aus drei
Läufen, in Klammern alle Läufe:

| FPS | Vorher, ohne LTO | Nachher, ohne LTO | Nachher, echtes Release-Profil |
| ---: | ---: | ---: | ---: |
| 24 | 4,4 s (1,8 bis 4,5) | 1,9 s (1,7 bis 2,4) | 1,0 s (0,7 bis 2,6) |
| 29,97 | 3,7 s (3,4 bis 5,2) | 1,7 s (1,7 bis 1,9) | 1,0 s (0,6 bis 1,1) |
| 30 | 5,5 s (5,4 bis 8,0) | 2,3 s (0,9 bis 3,0) | 0,8 s (0,7 bis 0,8) |
| 60 | nicht gemessen | 10,8 s (10,1 bis 11,1) | 1,6 s (1,5 bis 4,5) |

Fremde CPU-Last vor den Läufen: 2 bis 68 %, 1 bis 35 % und 11 bis 77 %. Der Lauf mit 2,6 s
hatte 77 %. Bei 24 und 30 FPS lief die Wiedergabe danach 60 s zu 100 % pünktlich, ohne
ausgelassenes Bild. Bei 60 FPS dauerte der Start in zwei weiteren Läufen mit 41 und 51 %
Last 6,9 und 5,3 s; nachgeladen wurde auch dort nicht.

Drei Ursachen bremsten den Start:

1. **Zu wenige Worker.** Je Bild in Arbeit waren 400 MB Arbeitsspeicher angesetzt, nötig
   sind 40 bis 100 MB. Mit 8 GB freiem Speicher rechneten nur 6 bis 10 statt 16 Worker.
2. **Die geschätzte Renderrate war zu niedrig.** Die langsame erste Runde zählte voll mit.
3. **Der Ton** wurde erst vorbereitet, als das Bild schon startklar war.

Das Durchsatzwerkzeug kam auf höhere Werte, weil es die Speichergrenze der App nicht kennt
und mit vollem Release-Profil gebaut war. LTO und eine einzige Codegen-Einheit verdoppeln
das Rendertempo ungefähr: 31 und 47 statt 14 und 18 Bilder/s mit 16 Workern, abwechselnd
unter voller Fremdlast gemessen. **Alle übrigen Startzeiten in diesem Dokument stammen aus
Builds ohne LTO** und sind im ausgelieferten Programm kürzer.

Danach kam mehr Reserve für Rechner mit wenigen Workern dazu. Sechs weitere Läufe mit dieser
Endfassung und echtem Release-Profil starteten bei 24 FPS nach 0,7 s (0,6 bis 0,9) und bei
30 FPS nach 1,3 s (1,2 bis 1,3), bei 1 bis 53 % Last.

**Schwacher Rechner, noch nicht ganz stabil:** Auf vier Threads begrenzt startet das
Videoprojekt mit 30 FPS nach 10 bis 14 s. Einer von fünf Läufen lud danach einmal für rund
0,6 s nach. Ohne die größere Reserve waren es drei von fünf, bei 8 bis 11 s Wartezeit. Auf
den vier Threads liefen auch andere Programme.

### 60 FPS

Die Sitzung hatte keinen aktiven Monitor. Die WebView zeichnete deshalb nur mit rund 55 Hz,
und mehr als etwa 92 % sind damit nicht möglich. In jedem Bildschirmtakt erschien ein neues
Bild. Was die App selbst schafft, zeigen zwei weitere Läufe über je 60 s:

| Modus | Projekt | Pünktlich erst / Cache | Ausgelassen |
| --- | --- | ---: | ---: |
| Normale Darstellung ohne Taktbremse (`--disable-frame-rate-limit --disable-gpu-vsync`) | Demo | 99,8 / 100 % | 0 / 0 |
| wie oben | Video, 7 bewegte Ebenen | 98,97 / 100 % | 0 / 0 |
| 60 Hz, Oberfläche per Software (`--disable-direct-composition`) | Demo | 89,4 / 96,4 % | 159 / 5 |
| wie oben | Video, 7 bewegte Ebenen | 13,2 / 99,3 % | 80 / 0 |

Der Software-Modus liest jedes Bild von der Grafikkarte zurück und ist kein normaler
Betrieb. Bei 13,2 % gab es eine Pause von 0,9 s mit Nachladen; danach zählen alle Bilder
als verspätet. Auf einem echten 60-Hz-Monitor ist die Wiedergabe nicht gemessen.

### 4K und schwacher Rechner

30 FPS, je 30 s. „Schwach“ heißt: App und WebView nur auf vier Threads, sonst derselbe
Rechner. Kompositionen über 1920 × 1080 spielt die Vorschau verkleinert ab.

| Fall | Pünktlich erst / Cache | Ausgelassen | Hänger |
| --- | ---: | ---: | ---: |
| Demo in 3840 × 2160 | 98,0 / 98,4 % | 16 / 14 | 1 / 1 |
| Video, 7 bewegte Ebenen in 3840 × 2160 | 96,5 / 100 % | 30 / 0 | 2 / 0 |
| Schwach, Demo | 99,8 / 100 % | 1 / 0 | 0 / 0 |
| Schwach, Video, 7 bewegte Ebenen | 31,8 / 100 % | 0 / 0 | 0 / 0 |

Bei 31,8 % reichte der Vorlauf einmal nicht: Die Wiedergabe pausierte 214 ms und lief von
selbst weiter. Alle Bilder danach zählen als verspätet, ausgelassen wurde keins.

### Ziehen

| Fall | P95 Bildabstand | Bildschirm in Ruhe |
| --- | ---: | ---: |
| Demo und Video, normale Darstellung bei 55 Hz | 18,8 bis 19,5 ms | 18,7 bis 19,9 ms |
| Demo und Video, 60 Hz per Software | 17,7 bis 18,1 ms | 16,7 bis 16,8 ms |
| Schwach | 19,4 bis 20,7 ms | 20,1 bis 20,5 ms |

Die Endlage stimmte immer auf den Pixel, jede Geste war ein Undo-Schritt.

### Nicht erreicht

1. **Ziehen mit P95 von höchstens 17 ms.** Gemessen sind 17,7 ms bei 60 Hz und 18,8 ms bei
   55 Hz. Im normalen Betrieb war das Ziehen so gleichmäßig wie der Bildschirm in Ruhe.
2. **Keine sichtbaren Hänger.** Einzelne Läufe standen für 0,5 bis 0,6 s. Dadurch fielen
   auch das Videoprojekt mit 30 FPS und drei der vier 4K-Läufe unter 99 %. Das kommt
   nicht aus der App: Eine leere Testseite mit einer einzigen WebGL-Fläche stockte in
   derselben WebView 6- bis 7-mal in 100 s genauso. Ob Grafiktreiber oder Sitzung die
   Ursache ist, ist offen.
3. **60 FPS mit 99 % auf dem Bildschirm dieser Sitzung**, siehe oben.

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
