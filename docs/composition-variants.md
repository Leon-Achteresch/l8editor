# Varianten mit eigenen Unterkompositionen (N01)

Im bestehenden Projektpanel eine Komposition wählen → **Variante …**. Die
Hauptkomposition wird kopiert. Unterkompositionen werden nur nach ausdrücklicher
Wahl kopiert; tiefere Quellen benötigen einen gewählten Pfad ab der Hauptkopie.
Die Liste zeigt pro Quelle ihre verwendenden Kompositionen. Geteilte Quellen
erscheinen einmal, auch wenn mehrere Ebenen oder Zweige sie verwenden. Abwahl
entfernt unerreichbar gewordene Nachfahren und die Bestätigung. Erst **Auswahl
als Variante kopieren** und **Variante erstellen** führen die Aktion aus.

Der native Vertrag erweitert `project.duplicate`; ein eigener `comp.duplicate`
existiert nicht. Normales Duplizieren bleibt unverändert:

```json
{"variant":{"root":1,"subcomps":[2,3],"expectedRevision":42,"confirm":true}}
```

`project.variantTree {root}` liest ausschließlich den erreichbaren
Kompositionsquellgraphen und liefert `{root,revision,nodes:[{id,name,children}]}`.
IDs sind ausdrücklich numerisch, keine Namensauflösung oder implizite native
Projektauswahl im Variantenmodus. `subcomps:[]` erstellt nur die Hauptkopie.
Zusätzliche normale `items`/`item`-Parameter sind in diesem Modus ungültig.

Vor jeder Mutation werden Revision, Bestätigung, vollständige eindeutige
zusammenhängende Auswahl und der Quellgraph erneut geprüft. Der ganze erreichbare
Graph darf höchstens 128 Kompositionen, 20000 Ebenen und 4096 Compquell-Verweise
enthalten. Fehlende Quellen und Zyklen einschließlich nicht gewählter Zweige
werden abgewiesen. Laufende native Textbearbeitung muss zuerst beendet werden.
Projektwechsel, Undo und Redo erhöhen die native Revision; alte Anfragen werden
abgewiesen. Im Frontend verwerfen Projektgeneration, Auswahl und Editorrevision
Dialogzustand und verspätete Antworten.

Jede gewählte Komposition wird genau einmal kopiert. Neue Namen verwenden den
vorhandenen Nummerierungsvertrag. Kopien behalten ihre bisherigen Projektordner,
Kommentare, Labels, Proxyeinstellungen, Kompositions- und Ebenendaten. Der
vorhandene Projektimport-Helfer `essential::offset_ids` erzeugt einen frischen,
begrenzt verschobenen ID-Bereich für Items, Ebenen, Property-/Gruppen-UIDs und
Essential-Graphics-Controls. Parent-/Matte-/Tracker-/Layer-Control-Verweise
(einschließlich Keywerten), Essential-Graphics-Verknüpfungen und Timeline-Spuren
zeigen auf die neuen Identitäten. Verweise aus kopierten Kompositionen auf
gewählte Compquellen zeigen auf deren Kopien. Nicht gewählte Compquellen sowie
Footage, Solids, Modelle und Medienersatz-Overrides bleiben geteilt. Originale
und ihre Verweise bleiben unverändert. Der native Rückgabewert enthält die
Hauptkopie in `items` und die vollständige `copies:[{original,copy}]`-Zuordnung.

Eine einzige bestehende `s.edit`-Transaktion umfasst alle Kopien; Undo entfernt
sie zusammen, Redo stellt dieselben IDs wieder her. Die native Projektauswahl
zeigt danach auf die Hauptkopie; die aktive Komposition wird nicht umgeschaltet.
Renderaufträge werden nicht dupliziert. Speichern nutzt unverändert das
Projektformat, ohne Migration.

**Grenze:** Expressions bleiben wörtlich erhalten. Explizite Compnamen oder
andere als Text gespeicherte Ressourcen-/Expressionbezüge werden nicht
analysiert oder umgeschrieben und können weiter Originale ansprechen. Auch
Zufallsfolgen können wegen neuer IDs andere Ergebnisse liefern. Es gibt keine
allgemeine Garantie identischer Renderpixel oder vollständiger Unabhängigkeit
beliebiger Expressions. Die Aktion klont den ausdrücklich gewählten
Kompositionsquellgraphen, keine Dateien und kein ganzes Projekt.

Native Sessiontests prüfen Daten, Originalerhalt, geteilte DAGs, Parent-/Matte-/
Tracker-/Property-/Essential-Verweise, Medienoverrides, ID-Bereiche, Fehler,
Undo/Redo und JSON-Roundtrip. Frontendtests prüfen Vorschau, explizite Wahl,
Zustimmung, Fehler, Busy-/Doppelklickschutz und Kontextwechsel. Der lokale
Browserfixture `tests/browser/composition-variant.html` verwendet echte
Projektpanel-/Dialogkomponenten mit ausschließlich synthetischer IPC.
Screenshots: `docs/screenshots/n01-composition-variant-{light,dark}.png`.
Echte native Desktop-/IPC-/Renderpixel-Abnahme und größere hierarchische
Gestaltung bleiben separate Handoffs.
