# Schriftfamilie mit bewusster Schnittzuordnung (N02)

Genau eine entsperrte Textebene auswählen. Im vorhandenen Inspector unter Source
Text **Schriftfamilie zuordnen** öffnen. Zielfamilie aus dem tatsächlichen
Fontinventar wählen, jeden Ausgangsschnitt ausdrücklich einem vorhandenen
Zielschnitt zuordnen und die Änderung des Grundwerts und aller Textkeys bestätigen.
Erst **Schriftzuordnung anwenden** mutiert die Ebene. **Zuordnung verwerfen** leert
die vorbereitete Zuordnung ohne Projektänderung. Zuklappen allein ist keine
Anwendung; Kontextwechsel verwerfen die vorbereitete Zuordnung.

Die Tabelle gruppiert gespeicherte Font-/Schnittpaare. Eine Zuordnung gilt für
jedes Vorkommen dieses Paares in Grundwert und allen vorhandenen Textkeys, auch
stummen Keys. Mehrere Ausgangsfamilien werden bewusst auf die eine Zielfamilie
zugeordnet. Gleiche Schnittnamen werden nicht ungefragt vorausgewählt. Fehlt ein
gleichnamiger Schnitt, ist eine ausdrückliche andere Zuordnung möglich; fehlende
oder nicht lesbare gewählte Schnitte werden vor Mutation abgewiesen. Kein
automatischer nächster Schnitt oder Fontfallback als erfolgreiches Mapping.

## Vorhandener Vertrag und Integration

- `text.fontFamilyPlan {comp,layer,prop}` liest die explizit ausgewählte aktive
  Source-Text-Eigenschaft und liefert aktuelle native Revision, Anzahl der
  Textstände/Keys, Ausgangsstile und das reale Inventar aus `text.fonts`.
- `layer.setText` erhält einen strengen opt-in Zweig:
  `{comp,layer,prop,expectedRevision,targetFamily,fontFamilyMap:[{source,style}],confirmFontChange:true}`.
  `source` ist die ID aus der gerade geprüften Übersicht. Andere Textattribute
  dürfen in diesem Zweig nicht mitgegeben werden. Auch unvollständige neue
  Mappingparameter gehen in die strenge Prüfung. Der herkömmliche Befehl und seine
  optionalen OpenType-Parameter bleiben verfügbar; `execute_checked` prüft den
  erweiterten echten Befehlsvertrag.
- Unmittelbar vor Änderung werden Auswahl, aktive Komposition, Revision und
  Fontinventar geprüft. Der Resolver muss einen lesbaren wirklichen Schnitt oder
  eine benannte variable Instanz liefern. Keine Fontinstallation, kein Download,
  kein Schreiben von Fontpräferenzen.
- Genau ein `s.edit` ersetzt ausschließlich Font-/Style-Werte in der vorhandenen
  Property. Keine Änderung von Text, Run-Längen/-Aufteilung, anderen Zeichen- oder
  Absatzformaten, Keyzeiten, Interpolation, Ease, stummen Keys, Labels, Ebenennamen,
  anderen Eigenschaften oder Ebenen. Keine neuen Keys und kein Sampling am CTI.
- Projektgeneration, Auswahl, Zeit und Editorrevision begrenzen die UI-Anfragen.
  Alte Antworten/Abschlüsse übernehmen keine frühere Zuordnung oder Zustimmung.
  Ungespeicherte Texteingaben und beschäftigte Ziele blockieren den Weg.

## Grenzen

Dieser Einzelzielweg bearbeitet eine ausgewählte Textebene. Der ergänzte
[Sammelwechsel](font-family-multi-target.md) verwendet ausdrücklich gemerkte Ziele
über mehrere Kompositionen. Keine gespeicherten Mappingvorlagen oder globale
Änderung von Fontdefaults.
Maximal200 Textkeys,32 unterschiedliche Ausgangspaare und4096 gespeicherte
Stileinträge. Unstrukturierte Legacywerte, jede Source-Text-Expression einschließlich
deaktivierter Einträge, aktive native Textbearbeitung und eigene variable
Fontachsen werden ausdrücklich blockiert. Keine automatische Datenreparatur oder
Achsenumrechnung. Benannte variable Instanzen aus dem Inventar bleiben auswählbar.

Vorhandene Faux-Bold/-Italic- und OpenType-Werte bleiben unverändert; die Prüfung
verhindert zusätzlich erfundenen Ersatz für den gewählten Zielschnitt. Glyphenfallback
des Renderers wird dadurch nicht abgeschaltet. Fontmetriken, Umbruch und Aussehen
können sich beim Familien-/Schnittwechsel ändern. Keine Layout-, Glyphen-, Sprach-
oder typografische Gleichheitsgarantie. Projektübergreifende Auswahl und eine
größere Zielauswahloberfläche bleiben offen; der explizite Sammelvertrag ist im
verlinkten Nachfolgepaket beschrieben.

## Verifikation am 17.11.2026

97 Tests in16 Frontenddateien: bestehender Inspector/Effekte sowie neue Schema-,
Zuordnungs-, Bestätigungs-, Abbruch-, Kontext-/Revisions-/Auswahlwechsel-,
Stale-Antwort- und Fehlerregressionen. Der erste gezielte Lauf enthielt26 Tests;
diese sind in der abschließenden breiteren Prüfung enthalten.

Native Prüfungen mit höchstens2 Jobs: sechs neue Tests über echte Session-/Property-
und `execute_checked`-Verträge; zusätzlich52 bestehende Textedit-Regressionen.
Gemischte Runs, Grundwert und mehrere Textkeys inklusive Metadaten, Erhalt anderer
Ebenen/Präferenzen, Undo/Redo und Project-JSON-Roundtrip geprüft. Gemeinsame
Frontend-JSON-Fixtures werden gegen tatsächliche native Stilübersichten geprüft.
Die Bestandssuite fand eine zwischenzeitliche Regression der aus der
Befehlsbeschreibung erzeugten Param-Schemas; abwärtskompatibel korrigiert und
abschließend grün. Typecheck, Rustformatierung und Bundlebuild mit synthetischen
Dienstwerten bestanden; die bestehende Chunkgrößenwarnung bleibt.

Browser: echte Inspector-/Property-/StudioSelect-/Checkbox-/Button-Komponenten
unter `tests/browser/font-family.html` mit synthetischer IPC. Familie und alle drei
Schnitte ausdrücklich gewählt, danach per Zustimmung und Tab/Enter angewendet;
Text und zwei Keycontrols blieben erhalten. Nach Projektwechsel mit gleichen IDs
keine alte Auswahl/Zustimmung. Hell1000px/Dunkel390px mit aktuellen Screenshots
geprüft, keine horizontale Überbreite oder überlagerte Controls.

Keine echte native Desktop-/IPC-GUI-/Font-Renderabnahme, keine gesamten
Frontend-/Rust-Suiten oder Windows-/Wasm-/Codec-Matrix ausgeführt. Native
Datenverifikation und synthetischer Browserablauf sind getrennte Nachweise.
Alle früheren F06-/UI-Handoffs und nativen Abnahmegrenzen bleiben offen.
