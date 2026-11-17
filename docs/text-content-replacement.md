# Text in ausdrücklich gewählten Kompositionen ersetzen · N20

Im bestehenden Projektpanel **Text finden …** öffnen. Der Dialog startet ohne
Kompositions- oder Trefferauswahl. Kompositionen ausdrücklich markieren, eine
nichtleere wörtliche Zeichenfolge eingeben und **Text suchen** wählen. Groß-/
Kleinschreibung ist relevant; keine Regex, Unicode-Normalisierung, Vorlagen oder
automatische Zielwahl. Leerzeichen werden wörtlich gesucht. Treffer überlappen
nicht (`AAAAA` mit `AA` ergibt zwei Treffer).

Die Suche zeigt Comp-/Ebenennamen, vollständigen gespeicherten Text, konkrete
Zeichenbereiche und den tatsächlichen Zeichenstil. Bereiche sind nullbasiert und
Ende exklusiv im nativen Vertrag, in der UI einsbasiert inklusiv. Gezählt werden
Unicode-Skalarwerte, keine UTF-8-Bytes oder JavaScript-UTF-16-Codeeinheiten.
Ausgelassene Ebenen werden mit Identität und Grund aufgeführt; deren Inhalte/
Textkeys werden nicht durchsucht, Trefferzahlen für diese Ebenen sind unbekannt.
Ein Treffer über mehrere Zeichenstile bleibt sichtbar, aber nicht wählbar.

Treffer einzeln wählen und einen Ersatz ausdrücklich eingeben. Leere Ersetzung
erfordert Bearbeitung des Ersatzfelds oder **Leerer Ersatz · löschen**. **Ersetzung
prüfen** liest vor jeder Mutation den vollständigen Vorher-/Nachher-Plan. Der Plan
zeigt gewählte Bereiche, Anteil aller gefundenen Treffer und betroffene Ebenen.
Der Lesebereich ist per Tab erreichbar und mit Home/End scrollbar. **Trefferwahl
ändern**, Text-, Ersatz- oder Kompositionswechsel entziehen Plan und Zustimmung.
Erst separate Zustimmung und **Ersetzungen anwenden** ändern gemeinsam alle Ziele.
Schließen/Escape vor Anwendung mutiert nichts; während Apply ist Schließen gesperrt.

## Bewusster erster Umfang

Unterstützt wird kanonischer statischer strukturierter Richtext. Jeder gewählte
Treffer muss vollständig innerhalb eines Zeichenstils liegen. Suchtext und Ersatz
enthalten keine CR/LF/NUL; andere vorhandene Zeilenumbrüche bleiben erhalten.
Der Ersatz erhält genau den Stil des ersetzten Bereichs. Das vorhandene
`TextDoc.replace_range` verschiebt verbleibende Zeichenstile und erhält übrige
Zeichen-/Absatzattribute; nach dem letzten ursprünglichen Treffer wird nicht erneut
gesucht. `$1`, Unicode und ähnliche Zeichen sind wörtlicher Inhalt.

Source-Text-Keys einschließlich stummer Keys, jede Source-Text-Expression auch
deaktiviert, Textanimatoren, gesperrte Ebenen, Legacywerte und nicht kanonische
Stil-/Absatzaufzeichnungen werden ausdrücklich ausgelassen. Keine Normalisierung
dieser Daten als Nebenwirkung. Aktive native Textbearbeitung lehnt den Weg ab.
Ungespeicherte Inspector-Textentwürfe blockieren Suche/Plan/Apply rein lesend;
N20 übernimmt oder verwirft sie nicht. Busy sperrt die UI. Andere Layeranimationen
und Eigenschaften bleiben bestehen.

Nur direkte Textebenen der gewählten Comp-IDs desselben Projekts, keine Rekursion
in Unterkompositionen, Projektvollsuche, gerenderten Expressionwerte, Essential-
Graphics-Overrides oder Suche in allen animierten Textständen. Keine Änderung von
Ebenennamen, Fonts, Fontdefaults oder Fontpräferenzen. Keine Glyphen-, Layout-,
Umbruch- oder Renderpixelgarantie. Die allgemeine N20-Idee bleibt außerhalb dieses
statischen Schnitts offen.

Grenzen: 1–32 eindeutige Kompositionen; maximal 2000 Ebenen und 128 Textebenen im
Suchumfang, 200 Treffer einschließlich blockierter Stilgrenztreffer. Je Text
maximal 64000 UTF-8-Bytes und je Suchumfang 256000 Textbytes; je Dokument höchstens
256 gespeicherte Run- und 256 Absatzeinträge. Suche/Ersatz maximal 256 Skalarwerte.
Ergebnistext je Ebene ebenfalls maximal 64000 Bytes. Gesamter Ergebniszuwachs ist
zusätzlich durch 200 Treffer × 256 Ersatzzeichen begrenzt. Bei Überschreitung wird
die ganze Suche/Planung abgewiesen, keine abgeschnittene Liste scheinbar vollständig
bestätigt. Umfang und Grenzen stehen im Dialog.

## Daten-/Commandvertrag

Alle drei Aktionen verwenden die bestehende native Command-/IPC-Registry:

- `text.searchContent {comps:[id],needle}` liefert `revision`, geordnete `comps`
  mit Namen, `scannedLayers`, `textLayers`, `total`, `targets`, `unsupported` und
  `limits`. Jeder Target enthält stabile `comp/layer/prop`, Comp-/Ebenennamen,
  vollständiges `before:TextDoc` und `hits:[{start,end,supported,style,reason}]`.
  `style` ist der wirkliche vollständige Zeichenstil oder null bei Stilgrenzen.
- `text.replacePlan {comps,needle,selected:[{comp,layer,prop,start,end}],replacement,expectedSearch}`
  verlangt die genaue ursprüngliche Suchübersicht. Erneute vollständige Suche,
  Prüfung aller gewählten Bereiche und Vorbereitung aller geänderten Dokumente.
  Antwort: `search`, genaue `selected`, `replacement`, `changedTargets` und
  `changes:[{comp,layer,prop,before,after,matches}]`. Keine Mutation.
- `text.replaceMatches {comps,needle,selected,replacement,expectedPlan,confirmReplace:true}`
  erzeugt den ganzen Plan erneut und vergleicht Revision, Compauswahl, IDs, Namen,
  Inhalte, sämtliche Dokument-/Stilattribute, Grenzen und Trefferauswahl. Fehlende,
  ungültige oder stale Ziele lassen alles unverändert. Ein gemeinsames `s.edit`
  ersetzt ausschließlich die vorbereiteten Source-Text-Werte. Ein Undo/Redo für
  alle Ziele; No-op ohne Revision/History. Abbruchflag vor Vorbereitung und innerhalb
  der atomaren Editaktion. Keine Abhängigkeit von aktiver Comp oder Layerauswahl.

Der vollständige Planvergleich berücksichtigt ausschließlich den verlustfreien
JSON-Zahlenwechsel `42.0` ↔ `42` innerhalb des sicheren Integerbereichs. Keine
Float-Toleranz oder Rundung verschiedener IDs. Damit funktionieren echte
JavaScript-IPC-Roundtrips mit vollständigen nativen Stilobjekten. Pläne sind
sitzungsgebunden; UI bindet zusätzlich Projektgeneration/Revision und ignoriert
verspätete Antworten. Keine persistierte Suche, Auswahl oder Zustimmung.

## Prüfungen · 17.11.2026

- 206 Frontendtests in 32 Dateien: Projektpanel, Inspector und Editor-/Projekt-
  Wechsel. Echte Engine-Transportfunktion mit Tauri-Mock, strenge Schema-/Stil-
  und Planantworten, exakte Auswahl/Ersetzung, leere Ersetzung, No-op, Fehler,
  separate Zustimmung, Doppelaktion, Abbruch, Busy, ausstehende Apply-Sperre und
  Projekt-/Revisions-/Late-Response-Wechsel. Echter Inspectorentwurf blockiert
  N20, Escape stellt Verwendbarkeit ohne Commit her.
- Neun neue native `execute_checked`-/Session-/TextDoc-Tests: zwei ausgewählte
  Kompositionen plus ungewählte Quelle, Richtext/Absatzformate, Unicode/Literaltext,
  Teiltreffer, Löschen, Stilgrenzen, ausgelassene Textkeys/Expressions/Animatoren/
  Locks/Legacy-/nicht kanonische Daten, Grenzen und nicht überlappende Suche.
  Read-only Daten/Revision/History/Auswahl, veraltete ursprüngliche Suche/finaler
  Plan, unrevisionierte Stiländerung, Projektwechsel mit wiederverwendeten IDs,
  Abbruch, No-op, ein Undo/Redo und Project-JSON-Roundtrip. Vollständige native
  Dokumente mit JavaScript-Zahlenroundtrip geprüft. Bestehende 52 Textedit-,
  35 Session- und 15 Fontmappingtests ebenfalls grün; insgesamt 111 native Tests.
  Cargo auf zwei Jobs und zwei Testthreads begrenzt.
- Typecheck/Build mit synthetischen Dienstwerten bestanden; bestehende große
  JS-Chunkwarnung. Rustformatierung und Diffprüfung vor Commit.
- T3 preview_status zuerst, eigener Vite1434/eigener Inkognito-Tab. Echte
  ProjectWorkspace-/Dialog-/Input-/Checkbox-/Button-/Motion-Komponenten mit
  synthetischer IPC: zwei Compziele, je erster von zwei Treffern, Ersatz `$1🌿`.
  Vorher-/Nachher-Lesebereich per Tastatur bis zum letzten Text gescrollt;
  Tab/Space/Tab/Enter bestätigte genau zwei Ersetzungen. Nicht gewählte `AA`
  blieben sichtbar erhalten. Projektwechsel leerte Suchtext, Auswahl und Zustimmung.
  Zweite Vorschau per Escape ohne Änderung verworfen. Aktuelle Hell1000×900- und
  Dunkel390×900-Screenshots geprüft, keine horizontale Überbreite/Überlagerung.
  Eigener Tab/Server beendet, temporäre Vitekonfiguration entfernt.

Keine gesamte Frontend-/Rust-/Host-/Tauri-Suite, kein nativer Desktoprelease,
keine echte native GUI-/IPC-/Font-/Renderpixelabnahme oder Windows-/Wasm-/Codec-
Matrix. Browserdaten/IPC sind synthetisch; native Datentests sind separat.

## Serieller Opus-Handoff

Größere Auswahl-/Treffer-/Planpräsentation im bestehenden Projektpanel und Dialog;
keine zweite Editoroberfläche, neue Suche oder Ersetzungsengine.

- Dateien: `src/editor/project/text-replace/TextReplaceLauncher.tsx`,
  `TextReplaceForm.tsx`, `TextReplaceResults.tsx`, `text-replace.css`,
  `hooks/use-text-replace.ts`, `lib/text-replace.ts`, `types/text-replace.ts`;
  Zugang in `src/editor/project/ProjectWorkspace.tsx`.
- Die drei echten Verträge oben und `textSearchSchema`/`textReplacePlanSchema`
  wiederverwenden, TanStack Query behalten. Vollständiger Text-/Zeichenstilkontext
  vorhanden; lang benannte Ziele, genaue Trefferumgebung und Formatunterschiede
  gezielt besser vergleichbar machen. Keine automatischen Ziel-/Trefferwahlen.
- Zustände: leer, explizite Compwahl, Suche, keine Treffer, unbekannter/staler
  Comp, native Fehler, ausgelassene Ebenen/gesperrte Stilgrenztreffer, genaue
  Trefferauswahl, nicht gesetzter vs bewusst leerer Ersatz, Preview, No-op,
  Zustimmung, Apply, Fehler/erneute Suche, Abbruch/Busy/Dirty und Kontextwechsel.
  Aktionssperre und ursprüngliche Such-/Planbindung niemals umgehen.
- Bestehende Primitives/Tokens, Dialog-Motion/Reduced-Motion, kompakte Hierarchie
  und Tab-/Home-/End-Bedienung erhalten. Screenshots
  `docs/screenshots/n20-text-replace-{light,dark}.png` und
  `tests/browser/text-replace.html` als reproduzierbaren Komponentenpfad nutzen.
  Danach Sol-Integration/Regressionen; native GUI-/Renderprüfung separat.
- N02-/N01-/N06-/F06-Handoffs und frühere native/Plattformgrenzen bleiben offen.
