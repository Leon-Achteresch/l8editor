# Loopperiode und Zeitversatz für einen gewählten Keybereich · N18

Im bestehenden Inspector mindestens zwei zusammenhängende Keys **einer** Property
bewusst auswählen. Die bestehende Mehrfachauswahl funktioniert mit Shift; auch
Tastaturfokus und Shift+Enter sind möglich. Unter **Keyframes bearbeiten** den
neuen Zugang **Loop einrichten …** öffnen. Es werden keine Keys automatisch gewählt.

Unterstützt wird genau eine entsperrte aktive Ebene und Property: numerische
Position/Skalierung oder skalare Drehung/Deckkraft. Die ursprünglichen Keys,
Werte, Zeiten, Ease-/Spatial-/Interpolationseinstellungen und Labels bleiben
unverändert. Der vollständige gewählte Bereich muss zusammenhängend sein; außerhalb
liegende Keys bleiben Bestandteil der ursprünglichen Kurve und können deren
Interpolation weiterhin beeinflussen. Kein Kopieren, Resampling oder Bereinigen.

Die Vorschau liest zuerst alle Originaldaten und die exakte native Keyauswahl.
Periode und Zeitversatz werden ausdrücklich in **Kompositionssekunden** eingestellt.
Die Vorgabe ist die gewählte Bereichsdauer bzw. die bisherige eigene Einstellung;
noch keine Anwendung. **Loop prüfen** liefert die genaue Expression und sechs
Zeit-/Quellzeit-/Wertprüfpunkte aus der tatsächlich vorhandenen Expressionruntime.
Änderung eines Felds entzieht Vorschau und Zustimmung. Erst getrennte Zustimmung
und **Loop anwenden** setzen die normale Property-Expression atomar. Schließen/
Escape vor Anwendung ändern nichts; während Apply ist Schließen gesperrt.

## Vorhandene Auswertung und bewusst gewählter Schnitt

Die bestehenden `loopIn`/`loopOut`-Funktionen im Expression-Prelude verwenden
positiven Modulo und `thisProperty.valueAtTime`; die Zeiten im Expressionmodell
sind Kompositionssekunden. `valueAtTime` der eigenen Property liest die ursprüngliche
Kurve vor Expressionauswertung und rechnet über Start/Stretch in gespeicherte
Layerzeit um. Die vorhandenen Loopfunktionen bieten keine frei einstellbare
Periode oder Phase für einen beliebigen inneren Keybereich.

Der Helper erzeugt deshalb eine gewöhnliche Cycle-Expression über diese bestehenden
Operationen, ohne Änderung an Expressionruntime, Interpolator oder Renderer:

```text
phase = ((time - rangeStart - offset) % period + period) % period
sourceTime = rangeStart + phase / period * (rangeEnd - rangeStart)
thisProperty.valueAtTime(sourceTime)
```

Der gewählte Quellbereich wird über die **gesamte** Zeitachse wiederholt, einschließlich
Zeiten vor dem ersten Key; kein ausschließlich nach dem letzten Key wirkendes
`loopOut`. Eine längere Periode verlangsamt, eine kürzere beschleunigt den Bereich.
Positiver Versatz verschiebt dessen Anfang nach hinten. Versatz bedeutet Zeitphase,
keinen anwachsenden Werteoffset wie beim vorhandenen Loopmodus `offset`.

Der Zyklus ist mathematisch halb offen und springt am Ende zum Anfang. Es gilt die
bestehende Double-Modulo-/Tickrundung der Runtime, auch an sehr engen Grenzen;
keine Epsilonkorrektur oder Nahtgarantie. 2D-Expressions behalten nach bestehendem
Runtimevertrag verdeckte Komponenten an ihrer ursprünglichen Zeit. Die Vorschau
wertet deshalb die echte Runtime aus, statt Ergebnisse eines zweiten Samplers als
gleichwertig auszugeben. Bei 3D werden die vorhandenen drei Komponenten ausgewertet.
Angezeigte Zeiten sind auf bis zu neun Nachkommastellen gerundet; Aktionsdaten und
Tickidentitäten werden dadurch nicht gerundet.

## Grenzen und Schutz

- Je Property 2–128 strikt zeitlich geordnete, ungemutete Keys gleichen numerischen
  Typs; mindestens zwei vollständig gewählte zusammenhängende Keys. Eine Auswahl
  über mehrere Ebenen/Properties, doppelte oder stale Keyidentitäten wird abgewiesen.
- Bereich und Periode 0,001–86400 Kompositionssekunden, Versatz ±86400 s. Eingaben
  werden auf native Ticks gerundet, nicht auf Frames. Key-/Compzeiten und Layerstart
  innerhalb ±86400 s. Positiver Stretch 0,01–10000%; jede vorhandene Keyzeit muss
  über die tatsächliche Kompositionssekundenbasis exakt zurücklesbar sein.
  Rückwärts-/Null-/ungültiger Stretch bleibt offen.
- Keine getrennten Positionsachsen, Color/Text/Path/Enum/Bool- oder Effektparameter,
  Time Remap, gemuteten Keys oder automatische Loop-Erkennung/Nahtkorrektur.
  Time Remap wird nicht aktiviert oder umgeschrieben. Originalproperty maximal
  256000 JSON-Bytes, numerische Metadaten vollständig serialisierbar. Mehrdeutige
  Layer-/Property-IDs und für den Expressionhost unsichere IDs werden abgewiesen.
- Vorhandene fremde, deaktivierte oder manuell geänderte Expressions werden nicht
  überschrieben. Nur die exakt unveränderte eigene `l8editor.cycle.v1`-Expression
  für dieselben Layer-/Comp-Keygrenzen kann aktualisiert werden. Die Konfiguration
  steht im normalen Expressionkommentar; keine neue Projektschema-/Datenmigration.
  Identische eigene Einstellungen ergeben No-op ohne History/Revision.
- Aktive native Textbearbeitung sowie offene Inspectorentwürfe blockieren den Weg.
  Der Helper übernimmt/verwirft keine Eingaben. Busy sperrt die UI. Eine fehlende
  oder fehlschlagende Expressionruntime bzw. Syntaxprüfung lehnt Plan/Apply vor
  Mutation ab; keine scheinbar angewendete deaktivierte Expression.
- Die Expression speichert die bewusst geprüfte Comp-Zeitspanne. Nach Verschieben,
  Stretch-/Dimensionsänderung oder Retiming erneut prüfen. Passt der bestehende
  Helper nicht mehr zu den gewählten Grenzen, zunächst separat entfernen. Keine
  automatische Nachführung oder Reparatur. Keine Naht-/Geschwindigkeits-/Render-
  oder Wahrnehmungsqualitätszusage.

## Daten-/Commandvertrag

- `keys.loopSource {comp,layer,prop}` liest explizite IDs und verlangt passende
  aktuelle native Comp-/Layer-/Property-/Keyauswahl. Antwort: `target`, `revision`,
  `path`, Namen, vollständiges `propertyJson`, `expressionBefore`,
  `previousSettings`, `startTick`, `stretch`, `threeD`, `selection`, alle `keys`
  und `rangeStart/rangeEnd/rangeDuration` in Kompositionssekunden.
  Jede Keyzeile enthält `layerTick/compTick` als exakte Dezimalstrings,
  `layerSeconds/compSeconds`, `selected` und `valueJson`.
- `keys.loopPlan {target,periodSeconds,offsetSeconds,expectedSource}` verlangt die
  vollständige unveränderte Quellübersicht. Antwort: `source`, auf Ticks gerundete
  `settings`, `config` mit exakten Tickstrings, `expression`, `changed` und sechs
  tatsächliche Runtime-`samples:{compSeconds,sourceCompSeconds,valueJson}`.
  Alle Prüfungen und Auswertungen sind rein lesend.
- `keys.setupLoop {target,periodSeconds,offsetSeconds,expectedPlan,confirmLoop:true}`
  rekonstruiert und vergleicht den **gesamten** Plan gegen aktuelle Revision, Auswahl,
  IDs, Originalwerte/Metadaten, Zeitbasis und Runtimewerte. Ein normales `s.edit`
  ändert ausschließlich `Property.expr`; ein Undo/Redo für den Schritt.
  Abbruchflag vor Vorbereitung und innerhalb der Editaktion. Stale-/Fehlerfälle
  erzeugen keine Teilmutation. Kein Merge mit früheren Aktionen.

DTOs werden streng typisiert deserialisiert; `42.0`/`42` über JavaScript ändern
keine f64-Semantik. Native Tickidentitäten oberhalb der sicheren JS-Integergrenze
und vollständige Propertydaten bleiben als Strings exakt erhalten. Keine persistierten
Pläne/Zustimmungen. UI verwirft sie bei Projekt-/Revisions-/Comp-/Layer-/Property-/
Auswahlwechsel und ignoriert verspätete Antworten oder Abschlüsse nach Unmount.

## Prüfungen · 17.11.2026

173 Frontendtests in 23 Dateien: bestehende Keyframe-/Inspector-/Editorwege sowie
neue Schema-/Transport-/Plan-/Zeitformat-/Bestätigungs-/No-op-/Busy-/Dirty-/Fehler-/
Abbruch-/Doppelaktions-/Late-Response-/Unmount- und Kontextwechseltests. Der echte
Inspectorentwurf blockiert den Helper ohne Commit. Native Antworten werden über
den tatsächlichen Engine-/Tauri-Mocktransport mit vollständigen Tokens geprüft.

Elf native Helpertests über echte `execute_checked`-/Session-/Expressionhost-Verträge:
read-only Quellübersicht/Plan; Scalar, 3D- und verdeckte 2D-Komponenten; proportionale
kurze/lange Perioden, Minimum1ms und negative Zeiten/Offsets; Bereichsgrenzen,
eigene/fremde/geänderte/deaktivierte Expressions, Runtime-/Syntaxfehler, Stale/
Abbruch/No-op, Originalkeys/-Metadaten und Auswahl, ein Undo/Redo und Project-JSON.
Vergleich mit tatsächlichem `loopIn`/`loopOut`, gemeinsame Frontend-Quellfixture und
JS-Zahlenroundtrip mit Tickidentitäten über 2^53. Für diese echten Evaluationstests
nutzt nur die Testkonfiguration die vorhandene Workspace-Expressioncrate als
Devdependency; kein neuer Produktions-Animationskern.

Zusätzlich vier Keymetadaten-/60 Timeline-/35 Sessionregressionen bestanden,
insgesamt 110 verschiedene native Tests. Cargo auf zwei Jobs/Testthreads begrenzt.
Typecheck und Bundlebuild mit synthetischen Dienstwerten bestanden; bestehende
große JS-Chunkwarnung. Rustformatierung und Diffprüfung vor Commit.

T3-Vorschau zuerst geprüft, eigener Vite1435/eigener Inkognito-Tab. Echte Inspector-/
Keyframe-/Dialog-/Input-/Checkbox-/Button-/Motion-Komponenten mit synthetischer IPC:
Keys bei2/4 Kompositionssekunden per Tab/Shift+Enter gewählt, Periode4 s/Versatz−0,25 s
geprüft und per Tastatur separat bestätigt; vier Keys erhalten. Erneutes Prüfen
ergibt No-op ohne Apply. Projektwechsel leert Auswahl/Expression/Plan. Neue Vorschau
per Escape ohne Änderung verworfen. Aktuelle Screenshots hell1000×900/dunkel390×900
auf Abstände, Umbruch, Überlagerungen und horizontalen Überlauf geprüft.

Keine komplette Frontend-/Rust-/Host-/Tauri-Suite, kein Desktoprelease oder echte
native GUI-/IPC-/Renderpixel-/Geräteabnahme. Windows-/Wasm-/Codec-Matrix offen.
Native Evaluationstests und synthetische Browserbedienung sind getrennte Nachweise.

## Serieller Opus-Handoff

Optional den funktionierenden bestehenden Keyframe-/Dialogweg gestalten: größere
Bereichs-/Kurven-/Phasenpräsentation, lange Namen, viele gewählte Keys und bessere
Darstellung des vorhandenen Expressionvergleichs. Keine zweite Editoroberfläche,
neue Loopengine oder Time-Remap-Erweiterung in dieser UI-Arbeit.

- Dateien: `src/editor/keyframes/loop/{LoopSetup,LoopSetupDialog,LoopSetupForm}.tsx`,
  `hooks/use-loop-setup.ts`, `lib/loop-setup.ts`, `lib/loop-time.ts`,
  `types/loop-setup.ts`, `loop-setup.css`; Zugang in `KeyframeEditor.tsx`.
- Obige reale Queries/Actions und `loopSourceSchema/loopPlanSchema` behalten.
  Exakte Tickstrings/Propertytokens nicht umformatieren oder aus dem Plan entfernen.
  TanStack Query, bestehende Primitives/Brandtokens/Dialog-Motion/Reduced-Motion
  nutzen. Nur bewusste Keyauswahl und separate Zustimmung.
- Zustände: fehlende/gemischte Auswahl, Laden/Fehler/Retry, nicht unterstützte
  Daten/Expression/Runtime, gültige Quellübersicht, ungültige Zeiten, Plan,
  entzogene Zustimmung, No-op, Apply/Fehler/Abbruch/Busy/Dirty, Wechsel/Unmount/
  verspätete Antworten. Kein alter Plan oder Applyabschluss im neuen Kontext.
- `tests/browser/key-loop.html` und `docs/screenshots/n18-key-loop-{light,dark}.png`
  als reproduzierbaren synthetischen Komponentenpfad weiterverwenden. Nach UI-Arbeit
  Sol-Integration/Regressionen, native GUI-/Renderabnahme separat ausweisen.
- Time Remap, Rückwärts-Stretch, Mehrziel-/Effekt-/weitere Loopmodi, automatische
  Nahtkorrektur und spätere automatische Nachführung bleiben eigenständiger Rest.
  Alle N20-/N02-/N01-/N06-/F06-Handoffs bleiben erhalten.
