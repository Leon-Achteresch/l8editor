# Zehn Designrichtungen für L8 Editor

Stand: 1. November 2026.

[Vergleich öffnen](index.html). Zehn Richtungen mit jeweils Einstellungen, Add-ons,
Projekten und Login: insgesamt 40 SVG-Ansichten. Die HTML-Datei ist eigenständig
und benötigt weder einen Server noch externe Bibliotheken oder Netzwerkzugriff.
Die Richtungs- und Ansichtslinks funktionieren auch mit Tastatur und Browserhistorie.

Dies sind statische Designstudien, keine fertig implementierten App-Oberflächen.
Die Navigation im Vergleich funktioniert; die gezeichneten Formularfelder,
Editoraktionen und Vorschauen sind nicht interaktiv. Projektnamen, Version,
Systemstatus, E-Mail und Kompositionen sind illustrative Beispieldaten.

## Empfehlung

**Studio** ist die beste Ausgangsbasis für die Einstellungen und die alltägliche
Bedienung. **Cutroom** zeigt die stärkere Projektübersicht: Arbeit erkennen, statt
Dateinamen durchsuchen. **Flow** eignet sich besonders für Text Match Cut: Eingabe
und Ergebnis bleiben gleichzeitig sichtbar. Diese Einschätzung ist mein Urteil
über die vorliegenden Entwürfe, keine externe Bewertung.

Die aktuelle App-Shell dient als gemeinsamer Rahmen. Die App selbst wurde für
diese Studie nicht umgebaut. Unterschiedliche Strukturen stehen im Mittelpunkt;
das Grundvokabular der Controls und der L8-Akzent bleiben erkennbar.

| Richtung | Skill | Entscheidender Unterschied |
| --- | --- | --- |
| Studio | impeccable | Seitenleiste, präzise Gruppen, große Werkzeugvorschau |
| Cutroom | design-taste-frontend | Kontaktbogen für Projekte, Schnittverlauf im Werkzeug |
| Frame | frontend-design | Visuelle Bibliothek mit nachgeordneten Details |
| Quiet | baseline-ui | Kleines Fenster und kurze Listen ohne Katalog-Navigation |
| Workbench | ui-ux-pro-max | Inspector rechts und Projektablage über dem Editor |
| Index | web-design-guidelines | Flache Such- und Tabellenstruktur für große Bestände |
| Folio | visual-design-foundations | Chronologische Arbeitsmappe und typografische Abschnitte |
| Flow | interaction-design | Fester Vorschauplatz mit danebenliegenden Eingaben |
| Focus | responsive-design | Einspaltige Struktur für schmale Arbeitsfenster |
| Precision | design-system-patterns | Einheitliches, dichtes Raster mit Eigenschaftenspalte |

Die Varianten sind eigene Interpretationen der gelesenen Skill-Prinzipien.
Sie wurden von derselben Codex-Sitzung entworfen. Es handelt sich nicht um zehn
isolierte Modellläufe oder einen kontrollierten Wirksamkeitstest der Skills.
Insbesondere Audit-, Responsive- und Designsystem-Skills geben keine fertige
Stilrichtung vor. Die statischen Screens demonstrieren Komposition; tatsächliche
Motion-Übergänge und eine responsive App-Implementierung stehen noch aus.

## Popularität und Eignung

Die recherchierten Ranglisten enthalten Installationszahlen, aber keine
vergleichbaren Nutzerbewertungen der Designqualität. Deshalb werden diese Zahlen
als **Verbreitung**, nicht als Qualitätsnoten berichtet. GitHub-Sterne beziehen
sich auf das **gesamte Repository**, oft mit vielen Skills. Die Zahlen unten sind
die gerundeten Anzeigen von skills.sh; die exakten GitHub-Sternzahlen und
installierten Commit-SHAs stehen in [sources.json](sources.json).

| Skill / Quelle | Installationen, ca. | Meine inhaltliche Einschätzung für L8 |
| --- | ---: | --- |
| [Frontend Design · Anthropic](https://skills.sh/anthropics/skills/frontend-design) | 1,1 Mio. | Gut für eigenständige visuelle Richtungen; konkrete Produktinhalte statt generischer Vorlagen |
| [Web Design Guidelines · Vercel](https://skills.sh/vercel-labs/agent-skills/web-design-guidelines) | 811.700 | Gut als Prüfung für Navigation, Fokus und Forms; kein Art-Direction-Skill |
| [Taste · leonxlnx](https://skills.sh/leonxlnx/taste-skill/design-taste-frontend) | 714.800 | Sehr passend dank eigener Regeln für App-Screens, Dichte und Datenwahrheit |
| [UI/UX Pro Max](https://skills.sh/nextlevelbuilder/ui-ux-pro-max-skill/ui-ux-pro-max) | 427.200 | Breite Mustersammlung; Suchergebnisse müssen auf Produktkontext geprüft werden |
| [Impeccable · pbakaus](https://skills.sh/pbakaus/impeccable/impeccable) | 377.400 | Sehr passend: Operate-Modus priorisiert Aufgaben, Präzision und vertraute Controls |
| [Baseline UI · ibelick](https://skills.sh/ibelick/ui-skills/baseline-ui) | 25.000 | Guter Qualitätsboden für vorhandene Komponenten; keine vollständige Designstrategie |
| [Responsive Design · wshobson](https://skills.sh/wshobson/agents/responsive-design) | 21.500 | Gute Ergänzung für schmale Fenster und adaptive Navigation |
| [Interaction Design · wshobson](https://skills.sh/wshobson/agents/interaction-design) | 16.600 | Gut für Vorschaukontinuität und Feedback; Codebeispiele an Projektregeln anpassen |
| [Design System Patterns · wshobson](https://skills.sh/wshobson/agents/design-system-patterns) | 16.300 | Gut für ein durchgängiges Control- und Tokensystem; ersetzt keine Gestaltungsentscheidung |
| [Visual Design Foundations · wshobson](https://skills.sh/wshobson/agents/visual-design-foundations) | 13.800 | Solide Grundlagen für Typografie, Abstände und Kontrast |

Zehn verschiedene aktive Skills aus sieben Original-Repositories wurden
heruntergeladen und unter `/Users/leon/.codex/skills/` installiert. Die Installation
erfolgte mit dem Codex-Skill-Installer und gepinnten GitHub-Commit-SHAs. Es wurden
keine Skills für andere Agenten installiert und keine Agent-Hooks aktiviert.
Die neuen Skills stehen für die automatische Skill-Auswahl ab dem nächsten Turn
zur Verfügung; ihre Dateien wurden für diese Studie bereits direkt gelesen.

Der populäre `redesign-existing-projects` ist ausdrücklich eingestellt und wurde
nicht als zusätzlicher Skill gezählt. Impeccables altes `frontend-design` ist
ebenfalls umbenannt; installiert wurde der aktuelle `impeccable`-Skill.

### Prüfung der Werkzeuge

- Originaldateien statt bloßer Katalogbeschreibungen geprüft; Versionen dokumentiert.
- Taste: App-spezifische Referenz und Generator geprüft, `true-black-flat` mit
  beibehaltenen Markenfarben und Typografie gewählt; Seed `1988216452`.
- Impeccable: Context-Loader, Operate-Referenz und Craft-Floor geprüft. Es fehlt
  ein bestätigtes PRODUCT.md. Daher kein vollständiger Impeccable-Produktionslauf
  und keine neue globale Produkt-/Designvorgabe für die App. Die Variante ist eine
  Studie nach den Gestaltungsprinzipien des Skills.
- UI/UX Pro Max: Produkt- und React-Abfragen geprüft. Die erste Designsystemsuche
  lieferte teilweise Marketingmuster statt App-Strukturen. Diese wurden verworfen;
  die gezielte Produktabfrage bestätigte flache Produktivitätsoberflächen mit
  funktionalen Microinteractions. Keine ungeprüfte Palette wurde übernommen.
- Vercel: aktuelle Original-Guidelines vor dem Review geladen.

## Visuelle Prüfung

Alle 40 Ansichten wurden in aktuellem Headless Chrome gerendert und aufgenommen.
Die fünf Kontaktbögen wurden visuell auf Abstände, Größen, Ausrichtung und
Überlagerungen geprüft. Dabei wurden ein überlaufender Projektabschnitt, eine
zu nahe Statuszeile und doppelte Projektauflistungen korrigiert. Die vier
Ansichten pro Richtung lassen sich im Vergleich jeweils in voller Größe ansehen.

- [Studio / Cutroom](previews/01-02.png)
- [Frame / Quiet](previews/03-04.png)
- [Workbench / Index](previews/05-06.png)
- [Folio / Flow](previews/07-08.png)
- [Focus / Precision](previews/09-10.png)

[verification.json](verification.json) dokumentiert die Prüfung der 40
Routen/Ansichten, der SVG-Textgrenzen und der Vergleichsseite bei 390 px Breite.
Der Vergleich skaliert die gezeichneten Desktop-Ansichten auf dem Smartphone;
dies ist kein Nachweis für eine responsive Umsetzung der App.

`node --check gallery.js` wurde ausgeführt. Keine TypeScript-, React-, Rust-,
Build- oder Konfigurationsdateien der App wurden geändert; deshalb wurden
`bun run typecheck`, `bun run test`, `bun run build` und Rust-Prüfungen für diese
Designstudie nicht ausgeführt. Die laufende App wurde nicht als verändert getestet.

## Reproduzieren

```sh
python3 design/skill-comparison-2026-11-01/generate.py
node --check design/skill-comparison-2026-11-01/gallery.js
node design/skill-comparison-2026-11-01/verify.mjs
```

`generate.py` benötigt ausschließlich die Python-Standardbibliothek. `verify.mjs`
nutzt Node.js mit eingebautem WebSocket und lokal installiertes Google Chrome
unter macOS; es startet ein eigenes kurzlebiges Profil und beendet es anschließend.
Die
Quelldaten und die eigenständigen SVGs liegen neben der Vergleichsdatei.
