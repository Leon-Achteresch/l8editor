# Vorschau-Rendering

Technik, Grenzen und frühere Messwerte der Wiedergabe. Kurzer Überblick, aktuelle Werte
und Messbefehle: [Wiedergabe in Projekt-FPS](playback-fps.md).

Stand: 22. Dezember 2026. Die Vorschau wurde an diesem Tag ersetzt. Alle Messwerte unter
[Alte Pipeline, Apple M3](#alte-pipeline-apple-m3) gelten nicht für den heutigen Code.

## Vorrendern

`l8engine_preview` nimmt einen unveränderlichen Projektstand auf und rendert den ganzen
Bereich, beginnend beim gewählten Startbild. Der Auftrag läuft nativ weiter, auch wenn das
Fenster den Fokus verliert. Ein neuer Auftrag, Stopp oder eine Bearbeitung bricht ihn ab;
fertige Bilder bleiben im Cache.

- **Worker:** ein eigener Rayon-Pool mit zwei Threads weniger als der Prozessor, höchstens
  16. Jeder Worker rendert ein ganzes Bild. Wie viele gleichzeitig arbeiten, begrenzt
  zusätzlich ein Drittel des freien Arbeitsspeichers (64 Byte je Pixel, rund 133 MB je
  Full-HD-Bild; gemessen sind 40 bis 100 MB). Wird der Speicher unterwegs knapp, warten
  alle Worker bis auf einen vor dem nächsten Bild.
  `RAYON_NUM_THREADS` überschreibt die Workerzahl.
- **Priorität:** Unter Windows laufen die Worker mit niedrigerer Priorität als die
  Oberfläche. Während der Wiedergabe hebt `playback_priority` nur die Prozesse der
  WebView an. Auf macOS hält eine `NSProcessInfo`-Aktivität den Auftrag im verdeckten Fenster aktiv.
- **Größe:** höchstens 1920 Pixel je Seite und 1920 × 1080 Pixel Fläche, höchstens
  40.000 Bilder je Auftrag. „Auto“ wählt die kleinste Stufe, die den Viewer noch füllt.

## Cache je Bild

`frame_keys` berechnet für jedes Bild einen Schlüssel aus den Ebenen, die es zu diesem
Zeitpunkt zeigt, samt Eltern, Matten und verknüpften Ebenen sowie Größe und Änderungszeit
der Mediendateien. Namen, Marker, Arbeitsbereich und Ton-Blenden zählen nicht. Daraus
folgt:

- Eine Bearbeitung rendert nur Bilder neu, in denen die geänderte Ebene sichtbar ist.
  Rückgängig findet die alten Bilder wieder.
- Identische Standbilder werden einmal gerendert.
- Ausdrücke und zeitabhängige Effekte auf Einstellungsebenen machen den ganzen Bereich
  voneinander abhängig. Dort verwirft jede sichtbare Änderung alle Bilder.

Reload Footage, `edit.purge` und ein Wechsel der Medienpfade machen alle älteren Bilder
ungültig, auch solche, die gerade noch geschrieben werden.

`frame_store` legt die verlustfrei gepackten Bilder in höchstens 64 temporären Dateien ab
128 MiB ab. Er belegt höchstens ein Viertel des freien Speicherplatzes und nie mehr als 24 GiB.
Ist er voll, weichen die ältesten Dateien, die der laufende Bereich nicht braucht, danach
die Dateien mit den spätesten Bildern dieses Bereichs. Reicht das nicht, spielt die App den
fertigen Anfang und nennt dessen Länge. Beim regulären Beenden werden die Dateien
freigegeben.

Der Anfang bleibt dabei lückenlos: Wird der Platz knapp, wartet ein fertiges Bild, bis alle
früheren gespeichert sind oder sicher noch hineinpassen (`preview_queue`).

## Wiedergabe

- **Start:** `playthrough` rechnet mit der kleinsten von drei Raten: seit Beginn samt halb
  fertiger Bilder, seit der ersten Runde aller Worker und über die letzten 1,5 s. Dazu
  kommen 250 ms Vorlauf und eine Reserve von 15 % bei 16 Workern, 28 % bei zwei und 43 %
  bei einem, weil wenige Worker stärker schwanken. Die ersten drei Bilder müssen geladen sein. Der
  Ton wird schon beim Klick vorbereitet.
- **Laden:** 4 bis 16 Plätze, zusammen höchstens 72 MiB. Unter Windows schreibt die App
  das entpackte Bild direkt in den gemeinsamen Speicher der WebView. Auf macOS und Linux,
  oder wenn dieser Speicher fehlt, kommt es als binäre IPC-Antwort.
- **Zeichnen:** WebGL2 mit zwei Texturen, das nächste Bild wird vorab hochgeladen. Ohne
  WebGL2 zeichnet `putImageData`.
- **Takt:** Hat die Komposition Ton und läuft sie in Projekt-FPS, ist die Audioausgabe die
  Uhr, sonst eine stille Systemuhr. `frame-tick` hält Bilder nahe der Taktgrenze
  gleich lang; ein Bild erscheint dafür höchstens 5 ms zu früh oder 3 ms zu spät.
- **Zu spät:** Ist ein gerendertes Bild noch nicht geladen, wird es übersprungen, damit
  Bild und Ton zusammenbleiben. Fehlt es im Cache oder dauert das Laden über 300 ms,
  pausiert die Wiedergabe samt Ton, zeigt den Fortschritt und setzt selbst fort.

## Ziehen im Viewer

`drag_layers` liefert beim Beginn eines Ziehens drei Teile: alles unter den bewegten
Ebenen, die bewegten Ebenen einzeln und alles darüber. WebGL setzt sie bei jeder
Mausbewegung zusammen. Erst das Loslassen schreibt ins Projekt, als ein Undo-Schritt.

Ebenen mit Bewegungsunschärfe kommen fertig verwischt an und folgen der Maus als Bild. Die
Unschärfe selbst berechnet erst das Loslassen neu.

Hängt das Bild anders von den bewegten Ebenen ab, rendert weiter die Engine. Das gilt für
Mischmodi, 3D, Matten, Ebenenstile, Einstellungsebenen oder Ausdrücke, für bewegte Ebenen
mit fremden Ebenen dazwischen und für mehr als 128 MiB Pixeldaten.

## Womit was geprüft wird

| Frage | Alte Skripte | Heute |
| --- | --- | --- |
| Start beim ersten und wiederholten Abspielen | `benchmark-preview` | `preview-pacing`, „erster Start“ und „fertiger Cache“ |
| Start mitten im Bereich, Schleifensprung | `benchmark-preview` | `preview-pacing`, „fertiger Cache“; Tests in `preview_tests.rs` |
| Vollständige Vorbereitung | `benchmark-preview` | `preview-pacing`, „Cache fertig nach“ |
| Bildabstände, ausgelassene Bilder, schwächste Sekunde | `benchmark-playback-fps` | `preview-pacing` |
| Fehlende Bilder beim Abspielen | `benchmark-playback-fps` | `preview-pacing`, „nachgepuffert“ und Hänger |
| Pixelvergleich mit der PNG-Referenz | `benchmark-preview` | `preview-pacing`, drei Bilder je Projekt; Tests in `preview_tests.rs` |
| Exitcode bei Verstoß | beide | `preview-pacing` und `drag-pacing` |
| Renderdurchsatz ohne Oberfläche | `--profile-native` | Beispiel `render-throughput` |
| Vorbereitung im unsichtbaren Fenster | `benchmark-preview` | nicht automatisch, siehe Grenzen |

Entfallen sind Vergleiche mit Wegen, die es nicht mehr gibt: PNG je Bild, Bitmap-Ansatz
und das unoptimierte Abhängigkeitsprofil.

## Render-Motor (23. Dezember 2026)

Vorher-Nachher-Messung der Engine ohne Cache und Oberfläche: Full HD, i9-12900 unter
Windows 11, nur CPU. Andere Builds liefen auf dem Rechner weiter, einzelne Läufe schwanken
deshalb. Alte und neue Fassung liefen abwechselnd mit demselben Build-Profil; die Tabelle
zeigt je Fall den mittleren von drei Läufen. „Vier Kerne“ heißt: Prozess fest auf vier
Performance-Kerne gelegt, sechs Worker.

| Projekt | 20 Worker vorher | 20 Worker jetzt | Vier Kerne vorher | Vier Kerne jetzt |
| --- | ---: | ---: | ---: | ---: |
| Demo | 170 FPS | 201 FPS | 137 FPS | 139 FPS |
| Videoprojekt | 17,2 FPS | 52,2 FPS | 10,1 FPS | 28,0 FPS |
| Schweres Projekt | 8,7 FPS | 27,1 FPS | 5,6 FPS | 16,1 FPS |

Prozessorzeit je Bild mit 20 Workern: Videoprojekt 1,10 → 0,35 s, schweres Projekt
2,06 → 0,68 s. Der Spitzenspeicher des schweren Projekts sank dabei von rund 5,5 auf
2,8 GB, bei vier Kernen von 2,3 auf 1,9 GB. Im Videoprojekt stieg er von 2,4 auf 2,9 GB.

**Videoprojekt:** Full-HD-Video (H.264), halbdeckende Farbfläche, vier Formen und drei Texte
in Bewegung, alle mit Bewegungsunschärfe, ein Text mit Glow. **Schweres Projekt:** dasselbe
mit einer Einstellungsebene aus Kurven, Glow (Radius 40) und Gaußscher Unschärfe (8).

Was die Zeit spart:

- **Bewegungsunschärfe:** Die Abtastungen einer Ebene werden Zeile für Zeile in einem kleinen
  Puffer summiert statt in einem Vollbild je Ebene. Leere und einfarbige Kacheln von
  16 × 16 Pixeln werden nicht abgetastet.
- **Unschärfe und Glow:** Spalten laufen in Streifen von 64 Pixeln durch alle drei
  Durchgänge, nur die benötigten Zeilen bleiben im Prozessor-Cache.
- **Einstellungsebenen**, die das ganze Bild decken, brauchen weder Kopie noch Matte.
- **Pixelpuffer** werden wiederverwendet statt neu angefordert: höchstens 256 MiB, nach zwei
  Sekunden Ruhe wieder frei.
- **Video:** Die Farbumwandlung rechnet mehrere Pixel gleichzeitig. Das Vorauslesen dekodiert
  nur noch; vorher konnten parallele Worker dasselbe Bild ein zweites Mal umwandeln.

**Bildgleichheit:** Verglichen wurden je Projekt fünf Bilder. Das Videoprojekt stimmt mit
der alten Fassung exakt überein, auch mit 4K-Video in H.264 und HEVC. H.264- und ProRes-Exporte sind
byteweise gleich (`movie_bytes.rs`). Beim schweren Projekt weichen 1.225 von 41 Millionen
Werten um eine von 255 Stufen ab.

**Hardware-Dekodierung (Media Foundation), geprüft und verworfen:** Sie spart Prozessorzeit,
macht das Rendern auf der Intel UHD 770 aber nicht schneller. Vier Kerne, Full HD: 20,9 FPS
gegen 30,8 FPS mit Software. 4K: 14,2 gegen 14,7 FPS (H.264) und 17,2 gegen 15,7 FPS (HEVC).
Mit einer eigenen Grafikkarte kann das anders sein, das wurde nicht gemessen.

Messen, aus `src-tauri/engine`:

```bash
cargo run --release -p l8engine-host --example render-throughput -- --clip=<video.mp4> --kinds=demo,real,look --workers=4,20
cargo run --release -p l8engine-host --example render-throughput -- --clip=<video.mp4> --kinds=look --profile --frames=12
```

`--dump=<Ordner>` speichert Vergleichsbilder, `--compare=<Ordner>` vergleicht damit.
Ohne optimierten Build (`--release`) sind die Zahlen nicht brauchbar.

## Grenzen

- `preview-pacing` und `drag-pacing` brauchen WebView2 und laufen nur unter Windows. Für
  macOS und Linux gibt es keine Messung der neuen Vorschau.
- Der Start im ausgeblendeten Fenster wird nicht gemessen. Die App darf ihr Fenster zwar
  minimieren, aber nicht per Skript zurückholen. Den Rücksprung nach einer Pause im
  Hintergrund prüft `frame-player.test.ts`.
- Ohne gemeinsamen Speicher gehen alle Bilder über IPC. Auf dem Messrechner kamen so unter
  Last nur rund 15 Bilder mit 1920 × 1080 pro Sekunde an. „Voll“ kann auf macOS und Linux
  deshalb stocken; „Auto“ überträgt meist deutlich kleinere Bilder.
- Kein Messwert garantiert Projekt-FPS für beliebige Projekte oder Rechner. Ist das
  Rendern langsamer als die Wiedergabe, wartet die App vor dem Start entsprechend länger.

## Alte Pipeline, Apple M3

**Historisch.** Die folgenden Abschnitte beschreiben die Pipeline bis Commit `483266f`:
Start nach dem ersten Bild, höchstens vier Worker, Pakete mit Zeilenänderungen im RAM oder
in einer temporären Datei und `putImageData`. Gemessen wurde auf einem Apple M3 mit 8
logischen CPUs und 16 GiB RAM unter macOS. Die Skripte dazu liegen nur noch in diesem
Commit; ansehen lassen sie sich mit
`git show 483266f:scripts/benchmark-preview.mjs` und
`git show 483266f:scripts/benchmark-playback-fps.mjs`.

### Alte Pipeline, Apple M3: 60-FPS-Dauerlauf (1. November 2026)

Drei Läufe zu je 60 Sekunden, 1920 × 1080, Projekt mit 60 FPS, vier Worker. Das strikte
60-FPS-Ziel wurde verfehlt.

| Fall | Ø Canvas-FPS | Wenigste Bilder in 1 s | P99 Bildabstand | Größter Bildabstand | Übersprungene Frames | Callbacks ohne Bild |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| RAM, laufende Vorbereitung | 59,96 | 59 | 18 ms | 40 ms | 2 | 0 |
| Datei, laufende Vorbereitung | 58,95 | 44 | 32 ms | 50 ms | 51 | 12 |
| Datei, fertig vorbereitet | 55,10 | 40 | 34 ms | 49 ms | 283 | 11 |

Rohdaten: [`playback-fps-results.json`](playback-fps-results.json).

### Alte Pipeline, Apple M3: Full HD, 500-ms-Ziel (1. November 2026)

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
beanspruchen; die damalige Pipeline lud ihre Pixel blockweise aus der Datei.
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

### Alte Pipeline, Apple M3: Sofortstart unter Full HD (1. November 2026)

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

### Alte Pipeline, Apple M3: vollständige Vorbereitung (1. November 2026)

Mac mit 8 logischen CPUs und 16 GiB RAM, Renderparallelität für beide Builds
auf **einen Worker** begrenzt, kein Engine-GPU-Compositor. Identische Demo,
Framezahlen und Ausgabegrößen. Jeder Fall beginnt mit geleertem Ebenencache.

| Animierter Bereich | Ausgangszustand | Damals neuer Weg | Beschleunigung |
| --- | ---: | ---: | ---: |
| 30 Frames, 320 × 180 | 2.801 ms | 36 ms | 77,8× |
| 30 Frames, 640 × 360 | 5.882 ms | 77 ms | 76,4× |
| 300 Frames, 630 × 354 | 74.705 ms | 989 ms | 75,5× |

Der vollständige 300-Frame-Bereich war auch mit ausgeblendetem Fenster nach
1.085 ms vorbereitet. Alle drei Hintergrundläufe und alle Canvas-Pixelvergleiche
waren erfolgreich. Die isolierte Wiederholung ergab 30 / 76 / 1.093 ms für die
drei Fälle, entsprechend 93,4× / 77,4× / 68,3× gegenüber der Ausgangsmessung.
Auch dabei waren alle Hintergrund- und Pixelprüfungen erfolgreich.
Innerhalb des bereits optimierten Builds beschleunigte die
damals neue Pipeline diese Fälle um 3,7–17,8×; die zusätzlichen Gewinne gegenüber dem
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
