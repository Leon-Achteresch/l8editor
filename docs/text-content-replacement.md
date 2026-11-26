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

Treffer einzeln wählen oder **Alle wählbaren Treffer auswählen** verwenden. Treffer über Stilgrenzen bleiben ausgelassen. Die Auswahl lässt sich vor der Vorschau einzeln anpassen oder komplett aufheben. Anschließend den Ersatz eingeben. Ein leeres
Ersatzfeld heißt „noch kein Ersatz“ und sperrt die Prüfung; auch ein geleertes
Feld ist kein Löschauftrag. Löschen nur über **Leerer Ersatz · löschen**; dann
ist das Feld gesperrt und der Dialog sagt „Gewählte Treffer werden gelöscht“.
**Ersetzung prüfen** liest vor jeder Mutation den vollständigen Vorher-/Nachher-Plan.
**Trefferwahl ändern**, Text-, Ersatz- oder Kompositionswechsel entziehen Plan und
Zustimmung. Erst separate Zustimmung und **Ersetzungen anwenden** ändern gemeinsam
alle Ziele. Schließen/Escape vor Anwendung mutiert nichts; während Apply ist
Schließen gesperrt.

## Dialogaufbau · Opus-UI 17.11.2026

Ein Dialog, zwei Bereiche, eine Fußleiste. Keine zweite Oberfläche, Suche oder Engine.

- Links Einrichtung: Compliste ohne Vorauswahl mit vollständig umbrechenden
  Namen und `#ID` (doppelte Namen bleiben unterscheidbar), Zähler `n/32`.
  Suchtext mit Enter oder **Text suchen**, Ersatzfeld mit Statuszeile
  (nicht gesetzt / löschen / `n/256 Zeichen, wörtlich` / Grenzfehler).
  „Umfang und Grenzen“ als aufklappbarer Hinweis.
- Rechts ein fokussierbarer Ergebnisbereich (Tab, Home/End, Pfeile scrollen):
  leer → Treffer → Plan. Treffer nach Komposition und Ebene gruppiert, jeweils mit
  `#ID`, Kontextausschnitt (±28 Zeichen, `…` bei Kürzung, `↵` für Umbrüche),
  markiertem Treffer, Zeichenbereich und Zeichenstil. Stilgrenztreffer bleiben
  sichtbar, sind nicht wählbar und nennen den Grund. Ausgelassene Ebenen stehen
  aufklappbar mit Identität und Grund; deren Trefferzahl ist unbekannt.
- Plan: Kopf `Suchtext → Ersatz` bzw. `→ löschen`, Umfang „x von y Treffern,
  n Textebenen ändern sich, m Textebenen ausgelassen“. Je Ebene gewählte Bereiche
  mit Stil und Vorher/Nachher nebeneinander (schmal untereinander); entfernte
  Zeichen als `<del>`, eingesetzte als `<ins>`, reine Löschung als roter
  Einfügestrich. Gespeicherte Absatztrenner werden als Zeilenumbruch gezeigt.
- Fußleiste: Status (Suche/Plan/Anwenden läuft, Auswahlumfang, „Keine Änderung.“)
  oder die separate Zustimmung „n Ersetzungen gemeinsam übernehmen“, daneben
  **Trefferwahl ändern** und **Ersetzungen anwenden** bzw. **Ersetzung prüfen**.
- Nach Suche, Plan und Rückkehr erhält der Ergebnisbereich den Fokus. Der Wechsel
  blendet kurz ein; bei reduzierter Bewegung ohne Versatz.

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

## Opus-UI-Abnahme und Sol-Integrationshandoff

Geliefert: Dialogaufbau oben. Verträge, Schemas, Hook-Guards (Generation/Revision,
Lock, Mounted, Dirty, Busy, Apply-Sperre) und genau ein `text.replaceMatches`
unverändert; der Hook meldet nur zusätzlich, welche Aufgabe läuft.

Browser (synthetische IPC, eigener Inkognito-Tab, Vite1436): 1100 px hell und
390 px dunkel; lange und doppelte Comp-/Ebenennamen, 14 Compziele, Stilgrenze,
drei ausgelassene Ebenen, Absatztrenner, Emoji. Tastatur: Space/Tab für Comps,
Enter sucht, Tab überspringt blockierte Treffer, End/Home scrollt den Plan,
Tab/Space/Tab/Tab/Enter wendet genau einmal an; ungewählte Treffer blieben.
Löschmodus, Projektwechsel bei offenem Plan (leerer Neustart) und Escape ohne
Mutation geprüft. Keine horizontale Überbreite. Gefunden und behoben:
Absatztrenner ohne Umbruch, Dialogcontainer durch Fokus verschoben.

Für Sol offen:
- Native Desktop-/IPC-/Font-/Renderprüfung im echten Tauri-Fenster.
- Optional ein Projektpanel-Integrationstest gegen echten Session-State statt Mock.
- Sehr große Treffermengen (200) rendern ohne Virtualisierung; bei Bedarf messen.
- N02-/N01-/N06-/F06-/N18-Handoffs und frühere native/Plattformgrenzen bleiben offen.

## Sol-Integrationsstand

Der oben historisch offene Fehlerfokus sowie der lokale Mengen- und native
Tauri-/IPC-Integrationsschnitt sind jetzt geliefert. Suchfehler/Retry fokussieren
den aktuellen Bereich, bewusste Eingaben und neue Kontexte werden nicht gestört.
220 gezielte Frontendtests, Typecheck/Build sowie native N20-Verträge separat
geprüft. Isoliertes echtes WebView/ProjectWorkspace → Auswahl → Suche → Plan →
Zustimmung → Apply → gemeinsames Undo/Redo und Escape bedient; weitergehender
normaler App-/Sync-/Plattform-/Renderumfang bleibt offen.

[Methoden, Messwerte, native Isolation und Grenzen](text-replacement-integration.md).
