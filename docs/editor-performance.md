# Reaktionszeiten im Editor

Das Budget für direkte Editorinteraktionen beträgt **100 ms** vom Auslösen der
Aktion bis zum nächsten Bildaufbau, einschließlich der Decodierung eines neuen
Vorschaubilds. Exportdauer, vollständiges Hintergrundrendern, Anmeldung und
Projektladen sind eigene Messgrößen. Ein bestandener Demolauf garantiert keine
100 ms für beliebige Projekte, Betriebssysteme oder Hardware.

**Das 100-ms-Ziel ist im vollständigen UI-Lauf noch nicht erreicht.** Die finalen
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

## Änderungen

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
bun scripts/serve-preview-benchmark.mjs --editor

# 12 Aktionen je Fall: Auswahl, nächster Frame, Ebenentiming, Undo.
# Die App endet bei einem Budgetverstoß mit Exitcode 1.
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/' RAYON_NUM_THREADS=1 \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark

# Zweiter Lauf in Dunkel; ?inspect hält das Fenster zur Sichtprüfung offen.
L8_PREVIEW_BENCHMARK_URL='http://127.0.0.1:1422/?dark&inspect' RAYON_NUM_THREADS=1 \
  src-tauri/target/debug/examples/preview-benchmark --inspect

# Vergleichsserver mit den ursprünglichen Quellen und der damaligen CSS-Erfassung:
# Zuerst den aktuellen Server beenden. Der Arbeitsbaum wird nicht verändert.
bun scripts/serve-preview-benchmark.mjs --editor \
  --baseline-ref=f43f4eb18879364b7adc46d215d98429d0b7ce4c

# Ordnerberechnung mit 5.000 offenen Ordnern und 5.000 Kompositionen:
bun scripts/benchmark-project-items.mjs \
  --baseline-ref=f43f4eb18879364b7adc46d215d98429d0b7ce4c
bun scripts/benchmark-project-items.mjs

# Profiling-Build mit React-Commit-Dauern und IPC-Zeiten (kein Budgetnachweis):
bun scripts/serve-preview-benchmark.mjs --editor --profile

# Explizite native Experimente; bleiben im normalen Testlauf ignoriert:
cargo test --manifest-path src-tauri/Cargo.toml --lib editor_phases -- --ignored --nocapture
cargo test --manifest-path src-tauri/Cargo.toml --lib editor_png_filters -- --ignored --nocapture
```

Der Benchmark wartet per MutationObserver auf den abgeschlossenen UI-Zustand,
decodiert das aktuelle Bild und wartet auf den nächsten `requestAnimationFrame`.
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
Vorteil bis zum dargestellten Bild und wurde zurückgenommen. Der produktive
PNG-Pfad und seine Bildqualität bleiben erhalten.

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
Anwendung. Die abschließenden Ergebnisse und Bedingungen stehen in
[editor-performance-results.json](editor-performance-results.json).
Windows/Linux, physische Low-End-Geräte, Anmeldung/Netzwerk, umfangreiche
Medienprojekte und die gesamte Anwendungsstartzeit sind nicht gemessen.
