# Gemeinsame Schriftzuordnung für explizite Ziele (N02)

Im bestehenden Inspector unter Source Text **Schriftfamilie zuordnen** öffnen und
**Für Sammelwechsel merken** wählen. Weitere Textebenen können in anderen
Kompositionen desselben Projekts bewusst ergänzt werden. **Sammelwechsel (N) …**
öffnet den vorhandenen Dialogtyp mit genau dieser Liste. Keine implizite Suche
durch alle Projektkompositionen. Entfernen und Schließen mutieren kein Projekt;
Projektwechsel leert die lokale Merkliste.

Der Dialog liest alle gewählten Grundwerte und Textkeys vollständig. Die native
Übersicht zeigt die tatsächlichen Comp-/Ebenennamen, Key-/Dokumentzahlen, alle
gespeicherten Ausgangspaare mit Vorkommenszahlen und die geladenen Fontfamilien
einschließlich realer Schnitte. Fehlende Ausgangsfonts sind gekennzeichnet.
Pro Ausgangspaar ist ein vorhandener Zielschnitt oder ausdrücklich **Beibehalten**
zu wählen. Damit bleiben nicht zugeordnete Stile einschließlich fehlender
Originalfonts unverändert. Es gibt keine automatische Schnittzuordnung.

**Gemeinsamen Plan prüfen** liest den vollständigen Änderungsplan ohne Mutation.
Erst separate Zustimmung und **Sammelwechsel anwenden** ändern gemeinsam alle
Ziele. Ein Nullplan zeigt „Keine Änderung“ und bietet keine Anwendung an. Nach
Änderung einer Zuordnung müssen Plan und Zustimmung neu erstellt werden.

## Bestehende native Verträge

Die Erweiterung liegt in `cmd/text_font_map/multi.rs`; der Einzelzielvertrag bleibt
mit seiner aktiven Einzel-Auswahlprüfung bestehen. Beide Wege verwenden dieselbe
Property-/Dokumentprüfung, echte Fontauflösung und `layer.setText`.

1. `text.fontFamilyPlan {targets:[{comp,layer,prop}]}` liefert die vollständige
   Quellübersicht: `revision`, geordnete `targets`, unionierte `sources` mit
   stabilen IDs innerhalb dieses Plans und `families`. Die Übersicht enthält
   geladene Herkunfts-/Variantenangaben und `available` für jedes Ausgangspaar.
2. `text.fontFamilyPlan {targets,targetFamily,fontFamilyMap,expectedInventory}`
   ergänzt `changedDocuments` je Ziel und insgesamt sowie
   `mapping:{targetFamily,fontFamilyMap,faces}`. `fontFamilyMap` enthält jedes
   Quellpaar genau einmal als `{source,style}`; `style:null` bedeutet ausdrückliches
   Beibehalten. `faces` benennt die tatsächlich aufgelösten nativen Face- und
   Instanz-IDs. `expectedInventory` muss exakt der ursprünglichen vollständigen
   Übersicht entsprechen. Eine veraltete Quellnummer darf nie neu interpretiert
   werden.
3. `layer.setText {targets,targetFamily,fontFamilyMap,expectedPlan,confirmFontChange:true}`
   rekonstruiert den gesamten Plan und vergleicht ihn vollständig. Revision,
   geordnete Ziel-/Property-IDs, Namen, Stile, Records, Fontinventar, echte
   Zielfaces und konkrete Zuordnung müssen übereinstimmen. Kein Teil-Apply nach
   Font-/Ziel-/Projekt-/Revisionswechsel oder Fehler. Der explizite Mehrzielzweig
   benötigt keine aktive Komposition oder implizite aktuelle Ebenenauswahl.

Alle Properties werden vorab geprüft und vorbereitet; ein gemeinsames `s.edit`
ersetzt ausschließlich geänderte Source-Text-Properties. Es ändert nur die
explizit zugeordneten Font-/Style-Werte. Inhalte einschließlich Literaltext und
Zeilenumbrüchen, Run-Aufteilung, übrige Zeichen-/Absatzformate, sämtliche Keys
einschließlich stummer Keys, Zeiten, Interpolation, Ease und Labels bleiben
erhalten. Ein Undo/Redo umfasst alle Ziele. Abbruch wird vor Vorbereitung und
innerhalb der atomaren Änderung geprüft. Kein neuer Key und kein CTI-Sampling.
No-op erzeugt keine Revision oder Historyaktion. Pläne sind sitzungsgebunden und
werden weder gespeichert noch zwischen Engineinstanzen ausgetauscht.

## Grenzen

Maximal32 explizite Comp-/Textebenenziele, je Ziel200 Textkeys/32 Ausgangspaare/
4096 Stileinträge; insgesamt1024 Keys,64 unionierte Ausgangspaare und32768
Stileinträge. Doppelte Ebenen, fehlende/stale Properties, gesperrte Ebenen,
unstrukturierte Legacytexte, Source-Text-Expressions und eigene variable Achsen
werden vollständig abgewiesen. Während nativer Textbearbeitung wird abgewiesen;
ungespeicherter Inspectorentwurf oder Busy blockiert die UI. Benannte variable
Instanzen bleiben gemäß vorhandenem Inventar auswählbar.

Eine Zielfamilie pro gemeinsamem Plan; jedes Ausgangspaar kann bewusst erhalten
bleiben. Keine Fontinstallation, automatische Inventar-Neusuche, Mappingprofile,
Projekt-Vollscans oder globale Defaultänderung. Keine Glyphen-, Layout-, Umbruch-
oder Renderpixelgarantie. Größere Zielauswahl und native Desktop-/IPC-/Font- und
Renderabnahme bleiben offen. Alle bisherigen F06-/N01-/N06-/Plattformreste bleiben
erhalten.

## Verifikation · 17.11.2026

- 136 Frontendtests in19 Dateien: bestehender Inspector, Einzelmapping und
  Editor-/Projektwechsel; mehrere Compziele, Schema/Inventory, Bewusstes
  Beibehalten, Plan-/Zustimmungsentzug, No-op, Fehler, Busy, ausstehende Applys,
  Schließ-/Entfernsperren sowie späte Antworten/Projektwechsel.
- 15 native Fontmappingtests einschließlich9 neuer Sammeltests über echte
  `execute_checked`-/Session-/Property-Verträge mit vorhandenen gebündelten Fonts:
  gemischte Stile in2 Kompositionen, Basis und je2 Textkeys mit Metadaten,
  fehlende Ausgangs-/Zielfonts, echte Änderung des geladenen Fontinventars,
  veraltete Quellübersicht und finaler Plan, Projektwechsel mit wiederverwendeten
  IDs, ungültiges letztes Ziel, Abbruch, No-op, ein Undo/Redo und JSON-Roundtrip.
  Gemeinsame native/Frontend-Planfixture; zusätzlich52 Textedit- und35
  Sessionregressionen bestanden. Cargo auf2 Jobs/Testthreads begrenzt.
- Typecheck, Bundlebuild mit synthetischen Dienstwerten und Rustformatierung
  bestanden. Bestehende Chunkgrößenwarnung; Diffprüfung vor Commit.
- T3-Vorschau zuerst geprüft, eigener Vite1433 und eigener Inkognito-Tab.
  Echte Inspector-/Dialog-/StudioSelect-/Checkbox-/Button-Komponenten unter
  `tests/browser/font-batch.html` mit ausdrücklich synthetischer IPC:2 Ebenen über
  Compwechsel gemerkt, JetBrains Mono/Regular für Bold und Regular gewählt,
  Italic ausdrücklich beibehalten, gemeinsamen Plan geprüft, separate Zustimmung
  und Tab/Enter angewendet. Zwei Ziele, Literaltext `AA🌿\nBB` und je2 Keycontrols
  erhalten; Projektwechsel leert Merkliste. Aktuelle Screenshots hell1000x900 und
  dunkel390x900: keine Überlagerung/horizontale Überbreite. Eigener Tab/Server
  geschlossen und temporäre Vitekonfiguration entfernt.

Keine gesamte Frontend-/Rust-Suite, echte native Desktop-/IPC-GUI-/Font- oder
Renderpixelabnahme, Windows-/Wasm-/Codec-Matrix oder Desktoprelease ausgeführt.
Native Datentests und synthetischer Komponentenpfad sind getrennte Nachweise.

## Serieller Opus-Handoff

Optional die größere Auswahl-/Planpräsentation innerhalb des bestehenden
Inspectors/Dialogs verbessern; keine zweite Editoroberfläche oder neue Engine.

- Dateien: `src/editor/inspector/font-family/batch/FontFamilyBatch.tsx`,
  `FontBatchDialog.tsx`, `FontBatchMapping.tsx`, `font-batch.css`,
  `hooks/use-font-batch-mapping.ts`, `hooks/use-font-batch-basket.ts`,
  `lib/font-batch.ts`, `types/font-batch.ts` und `FontBatchProvider.tsx`.
  `TextFontFamilyChange.tsx` ist der einzige Zugang; `Editor.tsx` stellt den
  projektgebundenen lokalen Provider bereit.
- Echte Daten: obige drei vorhandenen Query-/Command-Aufrufe. Native Antwort
  strikt über `fontBatchPlanSchema` prüfen; TanStack Query nutzen. Targeteinträge
  führen Comp-/Ebenennamen, Key-/Dokumentzahlen, `sources:[{source,records}]` und
  optional `changedDocuments`. Unionquellen führen `available` und Gesamtzahl.
  Keine erfundenen Ziele/Fonts, keine N+1-Projektqueries oder impliziten Scans.
- Bestehende Actions: Merken/Entfernen über `useFontBatchBasket`,
  `readFontBatchPlan` für Übersicht und finalen Plan; `context.execute` genau
  einmal für bestätigte Gesamtanwendung. Auswahl nur explizit erweitern.
- Zustände: leere/volle Merkliste, Laden/Fehler/Retry, ungültiges Ziel oder Font,
  unvollständige Zuordnung, fehlender Ausgangsfont/Beibehalten, geprüfter Plan,
  Nullplan, Zustimmung, laufender Apply, Fehler mit erneutem Prüfen. Keine alten
  Pläne/Zustimmungen nach Änderung der genauen Auswahl, Zuordnung, Revision oder
  Projektgeneration übernehmen. Laufenden Apply gegen Schließen/Entfernen sperren.
- Ziel: lange Namen/viele Quellen besser vergleichen, je-Ziel-Stilvorkommen und
  Änderungsumfang gezielt vertiefen. Bestehende Tokens/StudioSelect/Dialog/
  Button/Motion-/Reduced-Motion-Verträge bewahren; breite/schmale Screenshots und
  Auswahl-/Plan-/Bestätigungstests erneuern. Vorhandene screenshots
  `docs/screenshots/n02-multi-font-{light,dark}.png` und synthetische Fixture
  weiterverwenden. Native Desktop-/Font-/Renderabnahme separat ausweisen.
