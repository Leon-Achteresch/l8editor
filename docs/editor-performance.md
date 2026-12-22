# Reaktionszeiten im Editor

Das Budget für direkte Editorinteraktionen beträgt **100 ms** vom Auslösen der
Aktion bis zum nächsten Bildaufbau, einschließlich der Decodierung eines neuen
Vorschaubilds. Exportdauer, vollständiges Hintergrundrendern, Anmeldung und
Projektladen sind eigene Messgrößen. Ein bestandener Demolauf garantiert keine
100 ms für beliebige Projekte, Betriebssysteme oder Hardware.

**Alle Messwerte auf dieser Seite stammen aus dem November 2026: alte Vorschau-Pipeline,
Mac (soweit angegeben Apple M3, macOS).** Gewöhnliche Editorupdates nutzen weiter den
hier beschriebenen RGBA-Weg. Seit dem 22. Dezember 2026 sind Wiedergabe und Ziehen
umgebaut: Beim Verschieben, Skalieren und Drehen setzt WebGL die Ebenen zusammen
([Vorschau-Rendering](preview-performance.md#ziehen-im-viewer)). Das misst
`scripts/drag-pacing.mjs`, siehe [Wiedergabe in Projekt-FPS](playback-fps.md#wiederholen).

## Alte Pipeline, Mac: Messung vom 26. November 2026

Im hellen Editor auf macOS überschritt der Stand `07255f2` bei allen vier
Demoaktionen das Budget. Jeder Wert stammt aus zwölf Aktionen mit
`RAYON_NUM_THREADS=1` und geschlossenen Eigenschaftsgruppen. Das letzte
angezeigte Bild stimmte in beiden Läufen pixelgenau mit der nativen PNG-Referenz
überein.

| Aktion | Median, aktueller Stand | Maximum, aktueller Stand | Median, historisches Frontend `f43f4eb` |
| --- | ---: | ---: | ---: |
| Ebenenauswahl | 240 ms | 263 ms | 252 ms |
| Nächster Frame | 265 ms | 294 ms | 367 ms |
| Ebenentiming | 250 ms | 265 ms | 291 ms |
| Rückgängig | 261 ms | 276 ms | 312 ms |

Für den Vergleich lädt der Benchmark die Frontendquellen und das Bun-Lockfile
des gewählten Commits in ein temporäres Verzeichnis. Beide Frontends verwenden
denselben Messablauf und dieselbe native Engine.

### Kosten beim Sperren der Bedienelemente

Eine Checkbox-Regel mit `:has(:disabled)` verteuerte in WebKit Änderungen am
Sperrzustand von Buttons im ganzen Editor. Die Checkbox liest den Sperrzustand
ihrer Feldgruppe jetzt aus deren `data-disabled`-Attribut. Einzeln deaktivierte
Checkboxen und Checkboxen in deaktivierten Fieldsets verwenden weiterhin den
nativen `:disabled`-Zustand.

| Aktion | Vorher, hell (Median) | Danach, hell (Median / Maximum) | Danach, dunkel mit offener Textgruppe (Median / Maximum) |
| --- | ---: | ---: | ---: |
| Ebenenauswahl | 205 ms | 115 / 156 ms | 90 / 144 ms |
| Nächster Frame | 222 ms | 133 / 188 ms | 98 / 120 ms |
| Ebenentiming | 214 ms | 143 / 211 ms | 85 / 96 ms |
| Rückgängig | 212 ms | 144 / 244 ms | 101 / 126 ms |

Je zwölf Aktionen pro Fall auf demselben Mac, bei wechselnder Hintergrundlast.
Der Vorher-Lauf enthielt zusätzlich native Zeitmessungen. Das Erzeugen des
Editorzustands dauerte bei gewöhnlichen Aktionen rund 2 ms, das Rendern eines
neuen Vorschaubilds etwa 5–6 ms. Beide abschließenden Läufe verwendeten das
reguläre Stylesheet und lieferten pixelgleiche Endbilder. Einzelne Aktionen
überschritten weiterhin das Budget von 100 ms.

### Nativer Aufbau des Editorzustands

Der Editor übernimmt fertig erzeugte JSON-Werte für Befehle, Ebenen und
Eigenschaftsgruppen direkt in die Antwort. Zuvor serialisierte er diese Werte
beim Einfügen erneut. Bei verschachtelten Gruppen betraf das alle bereits
erzeugten Kinder.

Der native Test `editor_phases` misst die Demo einschließlich der abschließenden
JSON-Serialisierung. Fünf Läufe je Stand wechselten sich auf demselben Mac ab.
Der Median der fünf Laufmediane sank für `l8.editorState` von **1,519 auf
0,608 ms**, für `command.list` von **0,783 auf 0,416 ms** und für
`l8.snapshot` von **0,246 auf 0,203 ms**. Jeder Lauf maß zwölf Abfragen.
Diese Zeiten erfassen ausschließlich die native Verarbeitung. Ein Vergleich in
der Webansicht lieferte für 29 Antworten identische SHA-256-Prüfsummen. Darunter
waren die Zustände aller acht Demoebenen, vollständige und tiefenbegrenzte
Eigenschaftsbäume sowie ein PNG-Vorschaubild.

### Suche in großen Medienlisten

Im Chromium-Entwicklungsbuild enthielt das Projektpanel 5.007 sichtbare
Wurzelelemente. Die Suche nach `Aufnahme 49` ergab 199 Treffer. Gemessen wurde
vom Eingabeereignis bis zum zweiten Animationsframe, je drei Durchläufe bei
identischem Medienbestand und einer Panelgröße von 320 × 420 px.

| Aktion | Median vorher | Median mit begrenzter Zeilenzahl |
| --- | ---: | ---: |
| Treffer filtern | 142 ms | 23 ms |
| Suche leeren | 932 ms | 32 ms |

Im Ausgangszustand sank die Zahl der DOM-Elemente innerhalb der Liste von
50.081 auf 131. Die Browser-Testseite `tests/browser/project-usage.html?large`
verwendet synthetische Medien, ohne auf Dateien oder den nativen Decoder zuzugreifen.

### Erstes Öffnen der Timeline-Ansichten

In einer Komposition mit 72 Textebenen, je einer Videospur pro Ebene und leerer
Renderliste wurden zuvor alle drei Ansichten beim Öffnen der Timeline aufgebaut.
Die Timeline erstellt jetzt jede Ansicht beim ersten Besuch und erhält danach
ihre Eingaben. Bei ausgeblendeter Ebenenansicht pausieren neue Anfragen für
aufgeklappte Eigenschaftsbäume.

| Anfänglich geöffnete Ansicht | Vorher | Beim ersten Besuch laden | Eingesparte DOM-Elemente in verborgenen Tabpanels |
| --- | ---: | ---: | ---: |
| Ebenen | 586 ms | 555 ms | 661 |
| Spuren | 313 ms | 104 ms | 6.455 |
| Renderliste | 281 ms | 37 ms | 7.050 |

Median aus jeweils vier Seitenaufrufen mit WebKit im Entwicklungsbuild bei
1.360 × 840 px. Gemessen wurde ab dem React-Mount bis zum zweiten Animationsframe
nach Erscheinen des aktiven Panels, mit synthetischen Ebenen und ohne Decoder.

### Clip-Auswahl bei vielen Spuren

Nach dem ersten Klick auf einen Clip zeigt das Feld „Spur“ sofort die zugewiesene
Spur an. Die auswählbaren Audio- oder Videospuren werden erst bei Fokus oder
beim Öffnen des Feldes geladen. In einer Komposition mit 300 Videospuren und
je einem Textclip sank die Zeit vom Klick auf den ersten Clip bis zum zweiten
Animationsframe im Median von 67 auf 33 ms. Vor dem Fokussieren des Feldes
enthielt das Formular zuvor 300 unsichtbare Optionselemente, jetzt null.
Gemessen wurden fünf frische Seitenaufrufe je Version in WebKit bei
1.360 × 840 px im Entwicklungsbuild mit simulierter Engine-Auswahl.

### Effektbibliothek beim Projektstart

Solange der Medienbereich sichtbar ist, startet die Effektbibliothek keine
Katalogabfrage. Beim Öffnen von „Effekte“ lädt sie das Effektverzeichnis und
die eigenen Startwerte. Der direkte Aufruf der Animationsvorlagen lädt nur
deren Katalog. Die nativen Tests in `scripts/ux-qa.mjs` prüfen den ersten
Tabwechsel und wenden jeweils alle 308 Effekte und 68 Vorlagen an. Für jeden
Eintrag dekodieren sie ein Vorschaubild und vergleichen die Ebeneneigenschaften
nach dem Rückgängigmachen mit dem Ausgangszustand.

## Alte Pipeline, Apple M3: 108 Aktionen unter 100 ms

Die zweite Optimierung besteht beide abschließenden nativen UI-Läufe auf dem
Apple M3: **108 Aktionen, maximal 98 ms**. Der helle Lauf verwendet die anfangs
geschlossenen Eigenschaftsgruppen. Der dunkle Lauf misst zusätzlich das erste
Öffnen und weitere Umschalten der Textgruppe und lässt sie für Framewechsel,
Ebenentiming und Undo geöffnet. Der Nachweis gilt für diese Demo und diesen Mac.

Maximalwerte je zwölf Aktionen, einschließlich fertigem UI-Zustand und nächstem
`requestAnimationFrame` vor dem Paint:

| Aktion | Vor dieser Runde, dev opt0 | PNG-Kontrolle, dev opt1 | Aktuell, hell | Aktuell, dunkel mit Textgruppe |
| --- | ---: | ---: | ---: | ---: |
| Auswahl | 138 ms | 103 ms | 74 ms | 76 ms |
| Nächster Frame | 119 ms | 109 ms | 74 ms | 98 ms |
| Ebenentiming | 106 ms | 89 ms | 63 ms | 60 ms |
| Undo | 98 ms | 93 ms | 60 ms | 62 ms |
| Textgruppe öffnen/schließen | – | – | – | 11 ms |

Die PNG-Kontrolle lädt die Frontendquellen von `223e21a` mit derselben aktuellen
nativen Binary und demselben optimierten Dev-Profil wie die finalen Läufe.
Damit bleibt der Fortschritt auch ohne den Compilerwechsel sichtbar. Die erste
Spalte verwendet die vorherige Dev-Binary. Die Läufe erfolgten nacheinander auf
einem ruhigen Rechner ohne parallele eigene Builds oder Tests; daraus folgt
keine universelle Beschleunigungsquote. Demo-Öffnen: 153 ms vorher, 107 ms in der
PNG-Kontrolle, 94/78 ms aktuell hell/dunkel; kein vollständiger App-Kaltstart.

Die wesentlichen Änderungen dieser Runde (Stand November 2026):

- Normale Editorupdates übertragen native RGBA-Pixel binär über einen
  Tauri-Channel und zeichnen sie vor dem Paint direkt in ein Canvas. PNG-
  Kodierung, Base64 und der asynchrone Bilddecoder entfallen für diesen Pfad.
  Das Frontend validiert Header, Größe und Metadaten und verwendet eine
  ArrayBuffer-Ansicht ohne weitere JavaScript-Pixelkopie.
- Ein einziger nativer Framecache vergleicht die vollständigen Pixelbytes.
  Unveränderte Pixel oder Befehlslisten werden nur bei einer vom Client
  bestätigten Revision ausgelassen. Remounts, verlorene Antworten und andere
  Clients erhalten die vollständigen Daten. Dynamische Befehlsverfügbarkeit
  wird weiterhin nach jeder Aktion berechnet.
- Noch nie geöffnete Eigenschaftsgruppen mounten ihren Inhalt erst beim
  Öffnen. Danach bleibt er für Eingaben und Schließanimationen gemountet.
  Allgemeine Disclosure- und Formularinhalte bleiben standardmäßig sofort
  gemountet. Das reduziert besonders die Arbeit beim Ebenenwechsel.
- Tooltip-Provider werden geteilt, unveränderte Icon-Darstellungen übersprungen,
  Menücallbacks stabil gehalten und Shortcut-Indizes wiederverwendet.
  Unveränderte Teilbäume des Editorzustands behalten ihre Referenzen.
- Gewöhnliche Edits starten die native Arbeit vor dem React-Busy-Commit.
  Datei-Dialoge und der Schutz ungespeicherter Projekte werden weiter abgewartet.
- Das Dev-Profil optimiert auch die App-Crate mit `opt-level = 1`.
  Release verwendet bereits `opt-level = 3`; dessen Laufzeit wurde nicht neu
  gemessen. Die Änderung ist kein gemessener Release-Compilergewinn.

Die Komposition bleibt 1920 × 1080, die interaktive Vorschau unverändert maximal
960 px an der langen Seite. Der Cache hält nur ein Paket, höchstens 3.686.412
Byte (etwa 3,52 MiB), und wird ohne aktive Komposition geleert. Dies ist keine
Grenze für den gesamten Speicherverbrauch: Render-, Transfer-, IPC-, JavaScript-
und Canvas-Puffer kommen hinzu. Der vorhandene PNG-Pfad blieb damals für temporäre
Drag-Vorschauen und die Fehlerwiederherstellung verfügbar; die Full-HD-
Wiedergabepipeline und Exporte blieben in dieser Runde unverändert.

Die Rohpixel stimmen in Rust bei 0,0/0,4/4,8 Sekunden exakt mit dem decodierten
bisherigen PNG überein. Beide finalen WebView-Läufe vergleichen zusätzlich am
Ende die tatsächlichen Canvas-Pixel mit dem Referenz-PNG. Nicht jeder einzelne
Zeitmessungssample wurde ausgelesen. Ein ausprobierter binärer BMP-Pfad war
ebenfalls pixelgleich, behielt aber den Bilddecoder und verfehlte das Budget;
er wurde durch das direkte RGBA-Canvas ersetzt.

Prüfungen: Typecheck, Production-Build, **438 Frontend-Tests in 99 Dateien**,
**49 Rust-Tests** und nativer Beispielbuild bestanden. Fünf explizite Rust-
Profilingtests bleiben ignoriert. Aktuellen nativen Screenshot mit geöffneter
Textgruppe visuell geprüft. Die bestehende Chunkwarnung über 500 kB bleibt.
Rohdaten, Samples und Grenzen:
[editor-performance-round2-results.json](editor-performance-round2-results.json).

## Alte Pipeline, Apple M3: erste Runde unter fremder CPU-Last

**In der ersten Runde wurde das 100-ms-Ziel noch verfehlt.** Die damaligen finalen
Läufe auf dem Apple M3 mit 16 GiB RAM liefen bei starker fremder CPU-Last
(zeitweise etwa vier bis über sechs belegte logische Kerne, zusätzlich weitere
Arbeit). Diese Prozesse wurden nicht pausiert; die Last war nicht kontrolliert.
Eigene Builds und Tests liefen in diesen abschließenden Messungen nicht parallel.

Maximalwerte je zwölf Interaktionen, einschließlich Bilddecodierung und nächstem
Display-Callback; der dunkle Lauf ist eine zusätzliche Prüfung, kein direkter
Vergleich zur hellen Baseline:

| Aktion | Ursprünglich, hell unter Last | Optimiert, hell unter Last | Optimiert, dunkel unter Last |
| --- | ---: | ---: | ---: |
| Auswahl | 548 ms | 187 ms | 229 ms |
| Nächster Frame | 755 ms | 268 ms | 252 ms |
| Ebenentiming | 646 ms | 227 ms | 286 ms |
| Undo | 610 ms | 214 ms | 240 ms |

Das erstmalige Demo-Öffnen benötigte 542 ms in der geladenen Baseline sowie
302/214 ms in den finalen hellen/dunklen Läufen. Ein früherer vollständiger
Baseline-Lauf hatte 286/445/322/340 ms Maximalwerte; die Rohdaten dokumentieren
auch die Unterschiede zwischen den Lastsituationen. Aus diesen sequentiellen,
nicht lastkontrollierten Läufen folgt keine präzise universelle Beschleunigung.

Die reine Ordnerberechnung für 10.000 Elemente sank im direkt aufeinanderfolgenden
Bun-Vergleich im Median von 115,13 auf 0,80 ms; Maximalwerte 119,90 und 1,35 ms.

Prüfungen: Typecheck und Build bestanden, 417 Frontend-Tests in 94 Dateien sowie
44 Rust-Tests bestanden. Fünf explizite Rust-Profilingtests bleiben im normalen
Lauf ignoriert; die beiden neuen Experimente wurden zusätzlich einzeln ausgeführt.
Native Beispiel-App gebaut; aktuelle helle/dunkle Screenshots geprüft und mit
der Baseline verglichen. Die bereits zuvor vorhandene leichte Überlappung der
Timeline-Elternauswahl ist in beiden Ständen vorhanden. Die Buildwarnung für
Chunks über 500 kB bleibt bestehen; der Anwendungsstart wurde nicht gemessen.

### Änderungen der ersten Runde

- `l8.editorUpdate` führt Befehl, dynamische Befehlsverfügbarkeit,
  Projektzustand und benötigtes Vorschaubild in einem Engine-Thread-Durchlauf
  und einer IPC-Antwort zusammen. Vorher waren dafür bis zu fünf sequenzielle
  IPC-Rundreisen und mehrere React-Zwischenstände erforderlich.
- Reine Ebenen-/Keyframe-Auswahl verwendet das vorhandene Bild weiter.
  Geänderte Komposition/Zeit, fehlgeschlagene Vorschauen und unbekannte
  Befehle erzwingen weiterhin frische Pixel. Auch bei fehlgeschlagenen
  Mutationen wird der tatsächliche Enginezustand zurückgegeben. Bei einer
  fehlenden IPC-Antwort liest das Frontend den Zustand erneut, ohne den
  mutierenden Befehl zu wiederholen.
- Shortcut-Zuordnungen werden beim Start sowie nach Shortcut-Befehlen und
  beliebigen Batches neu gelesen. Dynamische Befehlszustände werden weiterhin
  nach jeder Aktion aktualisiert. Menüzuordnungen und Shortcut-Suchen verwenden
  Indizes statt wiederholter linearer Suchen; die geschlossene Befehlssuche
  baut keine Ergebnisliste auf.
- Unveränderte skalare Eigenschaftsfelder bleiben bei Zeitsprüngen gemountet.
  Offene Keyframe-Bereiche bleiben dadurch offen. Ungespeicherte Eingaben und
  Validierungsfehler werden beim Sprung synchron zurückgesetzt. Vektorfelder
  behalten ihr bisheriges Reset-Verhalten.
- Die Projektordnerberechnung indiziert Kinder und aufgeklappte Ordner einmal.
  Ein expliziter Stack bewahrt die Reihenfolge und verhindert Stack-Überläufe
  bei tiefen Importhierarchien. Suche, verwaiste Einträge und Zyklen behalten
  ihre bisherige Behandlung.
- Die Tailwind-Integration verfolgt lokale Modulimporte aus allen Laufzeit-
  Features, einschließlich Re-Exports, Aliasen, relativen Imports und Lazy
  Imports. Nicht erreichbare generierte UI-Beispiele werden von der
  Klassenerfassung ausgeschlossen. Diese Regeln verursachten in WebKit selbst
  ohne sichtbare Instanz zusätzliche `:disabled`-Style-Invalidierungen.
  Berechnete Imports deaktivieren die Optimierung konservativ. Quelldateien
  werden als Watch-Abhängigkeiten registriert; neue Verwendungen werden beim
  nächsten Stylesheet-Aufbau automatisch berücksichtigt.
- `StudioSelect` sperrt den sichtbaren Trigger und prüft Änderungen zusätzlich
  im Callback. Da diese kontrollierte Komponente keinen nativen Formularnamen
  besitzt, muss ihr versteckter Radix-Formularproxy nicht bei jeder Aktion
  deaktiviert werden. Damit entfallen unnötige Invalidierungen aller Optionen.

## Messung wiederholen

Die Messung verwendet eine separate, wegwerfbare native Engine-Sitzung und
verändert keine Nutzerprojekte. Das Frontend ist ein eingefrorener Production-
Build mit den echten Editor-, AppShell-, Menü-, Provider- und Canvas-Komponenten
sowie regulär kompilierten Tailwind-Styles. Authentifizierung und Router-
Navigation gehören nicht zu dieser Interaktionsmessung. Keine eigenen Builds
oder Tests parallel zur Messung starten.

```sh
# Aktueller Editor mit vollständigen Styles, getrenntes Terminal:
bun scripts/serve-preview-benchmark.mjs

# 12 Aktionen je Fall: Auswahl, nächster Frame, Ebenentiming, Undo.
# Die App endet bei einem Budgetverstoß mit Exitcode 1.
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/' RAYON_NUM_THREADS=1 \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Zweiter Lauf in Dunkel mit geöffneten Texteigenschaften.
# ?inspect hält das Fenster nach der Messung zur Sichtprüfung offen.
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?dark&expandedProperties&inspect' RAYON_NUM_THREADS=1 \
  src-tauri/target/debug/examples/preview-benchmark --inspect

# Kontrolle dieser Runde, bisheriges Frontend mit aktueller nativer Binary:
# Zuerst den aktuellen Server beenden. Der Arbeitsbaum wird nicht verändert.
bun scripts/serve-preview-benchmark.mjs --baseline-ref=223e21a

# Vergleichsserver mit den ursprünglichen Quellen und der damaligen CSS-Erfassung:
# Zuerst den aktuellen Server beenden. Der Arbeitsbaum wird nicht verändert.
bun scripts/serve-preview-benchmark.mjs \
  --baseline-ref=f43f4eb18879364b7adc46d215d98429d0b7ce4c

# Ordnerberechnung mit 5.000 offenen Ordnern und 5.000 Kompositionen:
bun scripts/benchmark-project-items.mjs \
  --baseline-ref=f43f4eb18879364b7adc46d215d98429d0b7ce4c
bun scripts/benchmark-project-items.mjs

# Profiling-Build mit React-Commit-Dauern und IPC-Zeiten (kein Budgetnachweis):
bun scripts/serve-preview-benchmark.mjs --profile

# Explizite native Experimente; bleiben im normalen Testlauf ignoriert:
cargo test --manifest-path src-tauri/Cargo.toml --lib editor_phases -- --ignored --nocapture
cargo test --manifest-path src-tauri/Cargo.toml --lib editor_png_filters -- --ignored --nocapture
```

Der Benchmark wartet per MutationObserver auf den abgeschlossenen UI-Zustand,
decodiert ein aktuelles PNG-Bild, falls vorhanden, und wartet auf den nächsten
`requestAnimationFrame`. RGBA-Pixel werden vorher im Layout-Effect gezeichnet.
Der Callback liegt unmittelbar vor dem Browser-Paint; der Timer misst keine
physische Display-/Scanout-Latenz. `phases` trennt Zustandsupdate, Decoder und
letztes Display-Callback. Das maximale gemessene Sample entscheidet über das
Budget; Mittelwerte oder Perzentile dürfen einen Ausreißer nicht verstecken.
Das erstmalige Öffnen der Demo wird separat als `demoOpenMs` ausgewiesen.

## Unkonventionelle Versuche

Die Filtermessung verwendete identische RGBA-Pixel der animierten Demo und
prüfte nach jedem Kodieren die vollständige Pixelgleichheit. Bei 960 px langer
Seite benötigte PNG Adaptive im Median 15,26 ms und 199.981 Byte; NoFilter
41,23 ms und 2.074.363 Byte. Bei 1920 px waren es 46,43 ms/473.851 Byte gegenüber
166,27 ms/8.296.178 Byte. „Kompression vereinfachen“ war damit in diesem Fall
langsamer und speicherintensiver.

Der feste Up-Filter senkte die reine 960-px-Kodierung auf 11,60 ms bei
209.141 Byte. Ein temporärer Produktversuch zeigte jedoch keinen verlässlichen
Vorteil bis zum dargestellten Bild und wurde zurückgenommen. Der damalige
produktive PNG-Pfad blieb erhalten; in der zweiten Runde wird er für normale
Editorupdates durch pixelgleiches RGBA ersetzt.

Das Profiling trennte außerdem reine React-Renderdauer und native IPC-Zeit von
den Kosten des DOM-Commits. Ein fünfsekündiges WebContent-Sampling zeigte
`Style::Invalidator::invalidateStyleForDescendants`,
`ElementRuleCollector::collectMatchingRules` und `invalidateIfNeeded` als die
größten aktiven CPU-Blöcke; die Aufrufe entstanden unter anderem beim Umschalten
versteckter `HTMLSelectElement`-Instanzen. Ein isolierter Lauf ohne relationale
`:disabled`-Regeln bestätigte den Zusammenhang. Dieser Diagnoseeingriff
(`?noHasDisabled`) ist kein gültiger Produkt-Budgetnachweis und wird in den
Rohdaten ausdrücklich markiert.

## Umfang und Grenzen

Die Oberfläche der Demo enthält acht Ebenen in einer 1920 × 1080-Komposition;
die interaktive Vorschau behält die bisherige maximale lange Seite von 960 px.
Die Full-HD-Wiedergabepipeline wird durch diese Änderung nicht verkleinert.
Die 10.000-Elemente-Messung erfasst die reine Ordnerberechnung, nicht das Rendern
von 10.000 DOM-Zeilen oder deren Vorschaubildern.

Frühe Versuche mit dem Editor ohne AppShell beziehungsweise ohne vollständige
Tailwind-Kompilierung sind Diagnosewerte und kein Nachweis für die gesamte
Anwendung. Die historischen Ergebnisse und Bedingungen der ersten Runde stehen
in [editor-performance-results.json](editor-performance-results.json), die
aktuellen in [editor-performance-round2-results.json](editor-performance-round2-results.json).
Windows/Linux, physische Low-End-Geräte, Anmeldung/Netzwerk, umfangreiche
Medienprojekte und die gesamte Anwendungsstartzeit sind nicht gemessen.
