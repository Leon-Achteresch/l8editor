# N06 · SRT-Import mit gewählter Cue-Animation

Im bestehenden Inspector unter **Komposition → Untertitel importieren** eine lokale
`.srt`-Datei wählen oder SRT-Text einfügen. Dateien dürfen UTF-8 oder UTF-16
mit BOM (Little Endian oder Big Endian) verwenden. Die sichtbare aktive Komposition ist
das einzige Ziel. Eine **Animation** bewusst wählen: **Ohne Animation**,
**Zeichen einblenden** (`fadeUpCharacters`) oder **Schreibmaschine** (`typewriter`).
**Vorschau prüfen** liest und validiert die vollständige Eingabe,
ohne Projektinhalt oder Undo-History zu ändern. Alle Texte und tatsächlich gerundeten
Intervalle werden angezeigt; abweichende Originalzeiten stehen darunter. Bei
Animationen steht zusätzlich pro Cue, ab wann alle Zeichen eingeblendet sind.
Ein Presetwechsel verwirft Vorschau und Zustimmung, erhält aber den SRT-Text.

Erst die separate Zustimmung „Neue Textebenen in … anlegen“ und **Untertitel
importieren** erzeugen neue editierbare Textebenen. Ein Fehlschlag verlangt eine neue
Vorschau. **Vorschau verwerfen** mutiert nichts. Projekt-, Kompositions- und
Frontend-Revisionswechsel leeren Eingabe, Vorschau und Zustimmung; verspätete
Datei-/Abfrage-/Importantworten werden nicht auf den neuen Kontext übertragen.

## Unterstützter Schnitt

- Genau schlichter SRT: positive streng aufsteigende Nummer, dann
  `HH:MM:SS,mmm --> HH:MM:SS,mmm`, dann mindestens eine Textzeile. Leerzeilen trennen
  Einträge. BOM und CRLF/CR werden akzeptiert; Textzeilen werden mit LF gespeichert.
- Bis 256000 Byte je Datei und nach Konvertierung in UTF-8, 200 Einträge und 4000 Byte Text je Eintrag. Keine WebVTT-
  Kennungen, Zeitzeilenoptionen, Zeitversätze oder Untertitel-Stilkonvertierung.
  Tags und Text wie `$1.layer` bleiben wörtlicher Text, keine HTML-/Batchauswertung.
- Zeiten sind Sekunden ab **Kompositionsbeginn 0**, unabhängig von Abspielposition
  und angezeigtem Start-Timecode. Der bestehende FrameRate-Vertrag rundet beide
  Grenzen auf den nächsten Kompositionsframe; das Ende ist exklusiv. Negative,
  leere, rückwärts laufende, überlappende oder außerhalb der Komposition liegende
  Intervalle werden vollständig abgewiesen. Nach Rundung mindestens ein Frame.
  Keine automatische Kürzung, Sortierung oder Zusammenführung.
- Pro Eintrag eine neue Ebene `Untertitel N`, zentriert in einer Textbox bei
  `[10 % Breite, 70 % Höhe, 80 % Breite, 20 % Höhe]`. Schriftgröße
  `clamp(5 % Höhe, 1, 72)`; Boxmaße mindestens ein Pixel, bei winzigen Formaten
  innerhalb der Komposition positioniert. Übrige neue Textattribute nutzen `layer.newText`.
  Keine Schutzbereichs-, Font-, Glyphen-, Zeilenumbruch- oder Überlaufgarantie.
  Danach sind die Texte über den vorhandenen Inspector bearbeitbar.
- Bestehende Ebenen, Textkeys und Animatoren werden nicht ersetzt. Einfügeposition
  und letzte Ebenenauswahl folgen den vorhandenen Layercommands. Der Import
  verändert die Abspielposition nicht. Undo/Redo betrifft den gemeinsamen
  Projektinhalt; keine zusätzliche Auswahlhistorie wird eingeführt.

## Echte Daten und Aktionen

`text.srtPreview {comp,text,animation?}` liefert `format:"srt"`, `timeBase:"compSeconds"`,
native `revision`, `selectedLayers`, `frameRate`, `duration`, `box`, `fontSize` und
`cues:[{number,sourceStart,sourceEnd,start,end,text}]`. Die Frontendantwort wird
streng validiert und gegen die sichtbare Zielkomposition geprüft.

`text.importSrt {comp,text,animation?,expectedPreview,confirmImport:true}` berechnet unmittelbar
vor der Mutation den gesamten Plan neu. Ohne identische Vorschau einschließlich
nativer Revision und Einfügeauswahl oder bei inaktiver/fehlender Komposition wird
nichts verändert. Aktive native Textbearbeitung blockiert den Import. Änderungen
an noch offenen Kompositionsentwürfen können den Plan beim normalen Commit vor
der Aktion veralten lassen; dann neu prüfen statt auf alte Maße zu importieren.

Der Import nutzt `engine.batch` mit `atomic:true`, danach pro Eintrag die vorhandenen
Befehle `layer.newText` und `layer.timing`. Bei gewählter Animation folgt
`layer.applyTextPreset {layer,preset,fitToCue:true}` im selben Batch. Der bestehende Batch schützt Rollback und
eine gemeinsame Undo-Grenze. Nur Erzeugungsschritte verwenden die neue explizite
Stepoption `literalParams:true`; Referenzen in nachfolgenden Timingschritten und
alte Batchaufrufe funktionieren unverändert. Importbefehle dürfen nicht selbst in
einem Batch verschachtelt werden. Keine neue Projektdatei- oder Renderengine.

## Begrenzte Cue-Animation

Der bestehende Presetkatalog und seine Range-Selektoren bleiben die Quelle; es
wird kein zweiter Preset-/Animationskern eingeführt. Der neue Modus `fitToCue:true`
ist auf die beiden genannten Preset-IDs und eine noch nicht animierte Textebene ohne
Source-Text-Keys/-Expression, mit Stretch100 und Start=In innerhalb der
Komposition beschränkt. Normale Presetanwendung ohne diesen Modus bleibt am
Abspielkopf mit den bisherigen Selektorlaufzeiten unverändert.

Für gerundete Grenzen auf Frameindizes `[first,last)` gilt `N=last-first`:
Die zwei existierenden Selektorkeys liegen lokal bei `0` und
`tick_of(first+floor(N/2))-tick_of(first)`. Der zweite Key erreicht den
Original-Endwert des Presets. Damit endet die Einblendung auf einem nativen
Kompositionsframe und spätestens einen sichtbaren Frame vor dem exklusiven Out.
Der verbleibende Teil des Cues hält den vollständig eingeblendeten Text. Bei zwei
Frames ist der erste verborgen und der zweite lesbar. Bei langen Cues skaliert die
Einblendung mit der Cue-Länge, ohne feste1,5-/2-Sekunden-Abhängigkeit. Presetwerte,
Ease-Einstellungen, Unicode-/Zeileninhalt und Cue-In/Out bleiben erhalten. CTI und
Display-Start beeinflussen die Einblendzeit nicht.

Animation benötigt mindestens zwei Frames je Cue. Ein einziges kürzeres Cue
weist den gesamten animierten Import vor Mutation ab; keine stille Verlängerung,
Auslassung oder Umschaltung auf ein anderes Preset. **Ohne Animation** akzeptiert
weiterhin Einframe-Cues und liefert exakt den bisherigen nativen Plan und
Erzeugungsweg. Die native API lässt `animation` für alte Aufrufe weg bzw.
akzeptiert `"none"`; nur die UI verlangt eine bewusste Wahl.

Animierte Antworten ergänzen `animation:"typewriter"|"fadeUpCharacters"` und
`animationEnd` pro Cue. Der gesamte Plan einschließlich Preset und Einblendzeiten
wird direkt vor dem atomaren Batch neu berechnet und verglichen. Die
Frontendvalidierung prüft außerdem die erwartete erste Hälfte der Cueframes
(Ticktoleranz1µs bei exotischen Bildraten). Unbekannte Presets, veränderte Vorschau,
aktive Textbearbeitung und stale Projekt-/Comp-/Revisions-/Auswahlkontexte bleiben
sicher abgewiesen. Batchfehler einschließlich einer fehlerhaften zweiten
Cue-Animation rollen alle Ebenen und Animatoren zurück. Vor Ausführung
abgebrochene Batches erzeugen ebenfalls keine Teilergebnisse. Ein Undo/Redo
betrifft alle importierten Cues samt Animationen gemeinsam.

Keine Ausblendung, individuelle Dauer-/Stagger-/Presetbearbeitung pro Cue,
Live-Animationsvorschau vor Import, Transkription, weitere Untertitelformate oder
Glyphen-/Überlauf-/Renderpixelgarantie. Nach Import sind die echten Textanimatoren
im vorhandenen Editor bearbeitbar. Der begrenzte N06-SRT-/Animationsschnitt ist
geliefert; größere Gestaltung und echte native Desktop-/IPC-/Renderpixelabnahme
bleiben offen.

## UI-Handoff und Prüfgrenzen

Dateien für spätere serielle Gestaltung: `src/editor/composition/subtitles/`
(Panel, Form, Hook, Schema), `CompositionSettingsPanel.tsx` und diese Dokumentation.
Die vorhandene MotionDisclosure und Button/Input/Checkbox/MotionTextarea sowie
`src/brand/tokens.css` bleiben der UI-Vertrag. Zustände: leer, keine bewusste Presetwahl, Dateilesen,
Vorschauprüfung, vollständige Trefferliste, unbestätigt, bestätigt, Anwendung,
Verwerfen, fehlerhafte Daten, stale Kontext und Erfolg. Akzeptanz: eindeutiges Ziel
und Zeitbasis, alle Einträge prüfbar, keine Mutation vor separater Bestätigung,
Tastaturbedienung, keine abgeschnittenen Texte/überlagerten Controls bei schmalem
Inspector. Keine zweite Importoberfläche erforderlich.

Die Browserfixture `tests/browser/subtitle-import.html` verwendet echte Komponenten
mit **synthetischer** Bridge und die mit dem Native-Test geteilte Vorschau.
Aktuelle Animationsscreenshots: `docs/screenshots/n06-subtitle-animation-{light,dark}.png`.
Der frühere reine Text-/Zeitschnitt bleibt in den Import-Screenshots dokumentiert.
Native Sessiontests belegen Parsing, Framezeiten, Literaltext, bestehenden
Text-/Animationsbestand, echte per-Zeichen-Selektorauswertung bei kurzen/langen
Cues,25fps/30000:1001fps/exotischer Bildrate, atomaren Fehler-/Abbruchrollback, Undo/Redo und Project-JSON-
Serialisierung. Native Desktop-/IPC-GUI-, Font-/Renderer-, Windows-/Wasm-/Codec-
und vollständige Suitenabnahmen bleiben offen. Alle früheren F06-/UI-Handoffs und
der projektweite N02-Sammelteil bleiben unverändert offen.
