# N06 · schlichter SRT-Text-/Zeitimport

Im bestehenden Inspector unter **Komposition → Untertitel importieren** eine lokale
UTF-8-`.srt`-Datei wählen oder SRT-Text einfügen. Die sichtbare aktive Komposition ist
das einzige Ziel. **Vorschau prüfen** liest und validiert die vollständige Eingabe,
ohne Projektinhalt oder Undo-History zu ändern. Alle Texte und tatsächlich gerundeten
Intervalle werden angezeigt; abweichende Originalzeiten stehen darunter.

Erst die separate Zustimmung „Neue Textebenen in … anlegen“ und **Untertitel
importieren** erzeugen neue editierbare Textebenen. Ein Fehlschlag verlangt eine neue
Vorschau. **Vorschau verwerfen** mutiert nichts. Projekt-, Kompositions- und
Frontend-Revisionswechsel leeren Eingabe, Vorschau und Zustimmung; verspätete
Datei-/Abfrage-/Importantworten werden nicht auf den neuen Kontext übertragen.

## Unterstützter Schnitt

- Genau schlichter SRT: positive streng aufsteigende Nummer, dann
  `HH:MM:SS,mmm --> HH:MM:SS,mmm`, dann mindestens eine Textzeile. Leerzeilen trennen
  Einträge. BOM und CRLF/CR werden akzeptiert; Textzeilen werden mit LF gespeichert.
- Bis 256000 UTF-8-Byte, 200 Einträge und 4000 Byte Text je Eintrag. Keine WebVTT-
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

`text.srtPreview {comp,text}` liefert `format:"srt"`, `timeBase:"compSeconds"`,
native `revision`, `selectedLayers`, `frameRate`, `duration`, `box`, `fontSize` und
`cues:[{number,sourceStart,sourceEnd,start,end,text}]`. Die Frontendantwort wird
streng validiert und gegen die sichtbare Zielkomposition geprüft.

`text.importSrt {comp,text,expectedPreview,confirmImport:true}` berechnet unmittelbar
vor der Mutation den gesamten Plan neu. Ohne identische Vorschau einschließlich
nativer Revision und Einfügeauswahl oder bei inaktiver/fehlender Komposition wird
nichts verändert. Aktive native Textbearbeitung blockiert den Import. Änderungen
an noch offenen Kompositionsentwürfen können den Plan beim normalen Commit vor
der Aktion veralten lassen; dann neu prüfen statt auf alte Maße zu importieren.

Der Import nutzt `engine.batch` mit `atomic:true`, danach pro Eintrag die vorhandenen
Befehle `layer.newText` und `layer.timing`. Der bestehende Batch schützt Rollback und
eine gemeinsame Undo-Grenze. Nur Erzeugungsschritte verwenden die neue explizite
Stepoption `literalParams:true`; Referenzen in nachfolgenden Timingschritten und
alte Batchaufrufe funktionieren unverändert. Importbefehle dürfen nicht selbst in
einem Batch verschachtelt werden. Keine neue Projektdatei- oder Renderengine.

## Offener Teil und UI-Handoff

N06 insgesamt bleibt **teilweise offen**: keine Animation neuer Untertitel.
Die vorhandenen Textpresets haben feste Selektorlaufzeiten (etwa 1,5 Sekunden bei
`fadeUpCharacters`, 2 Sekunden bei `typewriter`) und keine geprüfte Kopplung an
beliebige Cue-Längen. Keine ungeprüfte Animation über den Out-Punkt hinweg.
Ein späteres Paket muss Presetwahl, lokale Zeitbasis, kurze Cues und den Erhalt
der Intervallgrenzen explizit lösen und testen.

Dateien für spätere serielle Gestaltung: `src/editor/composition/subtitles/`
(Panel, Form, Hook, Schema), `CompositionSettingsPanel.tsx` und diese Dokumentation.
Die vorhandene MotionDisclosure und Button/Input/Checkbox/MotionTextarea sowie
`src/brand/tokens.css` bleiben der UI-Vertrag. Zustände: leer, Dateilesen,
Vorschauprüfung, vollständige Trefferliste, unbestätigt, bestätigt, Anwendung,
Verwerfen, fehlerhafte Daten, stale Kontext und Erfolg. Akzeptanz: eindeutiges Ziel
und Zeitbasis, alle Einträge prüfbar, keine Mutation vor separater Bestätigung,
Tastaturbedienung, keine abgeschnittenen Texte/überlagerten Controls bei schmalem
Inspector. Keine zweite Importoberfläche erforderlich.

Die Browserfixture `tests/browser/subtitle-import.html` verwendet echte Komponenten
mit **synthetischer** Bridge und die mit dem Native-Test geteilte Vorschau.
Screenshots: `docs/screenshots/n06-subtitle-import-{light,dark}.png`.
Native Sessiontests belegen Parsing, Framezeiten, Literaltext, bestehenden
Text-/Animationsbestand, atomaren Fehlerrollback, Undo/Redo und Project-JSON-
Serialisierung. Native Desktop-/IPC-GUI-, Font-/Renderer-, Windows-/Wasm-/Codec-
und vollständige Suitenabnahmen bleiben offen. Alle früheren F06-/UI-Handoffs und
der projektweite N02-Sammelteil bleiben unverändert offen.
