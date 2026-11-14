# Produktbefund und Konzepte

## Tatsächlicher Ausgangspunkt

**Fakt (Code):** Tauri 2 + React 19/TypeScript, Rust-Engine auf eigenem Owner-Thread. IPC bündelt Snapshot, Commands und Frame in `src-tauri/src/editor_state.rs`. TanStack Query für Abfragen, Zustand für UI-Präferenzen, Zod für Grenzen. `use-editor.ts` serialisiert Editoraktionen, schützt Projektwechsel und speichert Checkpoints. `docs/convex-local-first.md` beschreibt lokale Engine/IndexedDB mit kontogebundenem Cloudabgleich; **Medien bleiben lokal**, Zusammenarbeit ist nicht aktiviert. README ist teilweise noch Einrichtungsdokumentation; die neueren Sync-Dokumente und der Code sind hier aussagekräftiger.

**Fakt (Funktionsumfang):** Ebenen- und Spuransicht, Keyframes/Easing, Eigenschaften/Expressions, Effekt-/Animationsbibliothek, Tracking, Canva-Import, Text Match Cut, Vorschauauflösung/RAM-Preview, Export und Queue. `docs/qa/feature-audit.md` dokumentiert umfangreiche UI-/native Prüfungen, aber kein vollständiges aktuelles Nutzungsbild. Die Engine enthält zusätzliche Pfad-, Proxy-, Template- und Lottie-Befehle. `cmd/essential.rs` kennt veröffentlichte Parameter und pro Instanz überschriebene Werte. `cmd/file.rs` importiert Daten-Footage. Neue Features müssen darauf aufbauen.

**Schlussfolgerung (keine Persona-Studie):** Primärer Fit sind Motion-Designer und kleine Video-/Designteams, die Layeranimationen, Titel und Social-/Kampagnenassets lokal herstellen. Agenturen mit externen Übergaben und Inhouse-Teams mit wiederkehrenden Textversionen sind plausible Untergruppen. Keine bestätigten Kunden, keine aktive Nutzerzahl oder belegte Zahlungsbereitschaft aus dem Repository ableitbar.

**Roadmap:** `src-tauri/engine/docs/roadmap.md` (10.10.2026) zielt auf AE-Parität, zuerst Crashes, Fidelity, reale Zuverlässigkeit, Import und Performance. Sie enthält historische EffectCraft-/egui-Aussagen und Modellstunden; diese sind kein aktueller Lieferplan für das React-Produkt. Aktuelle QA-/Preview-Dokumente fokussieren Robustheit und flüssige Vorschau. Die Vorschläge ergänzen diese Richtung; keine Verdrängung ungeklärter Stabilitätsarbeit.

**Design:** L8 Console System: Inter 13 px, 28-px-Zeilen, 40-px-Panelleisten, dunkle neutrale Flächen, Lime #b8f03c, 4/8/12/16/24-Abstände, Pill-Buttons. Bestehende CommandPalette als einziger Befehlssucheinstieg. Je Panel höchstens eine Kopf- und Fußleiste. Designreferenzen 2096997673135911371_1 und 2096840893638598693_2 bestätigen dichte präzise Tools; Projekt-Tokens bestimmen die konkreten Werte.

### Codekarte / graphify-Grenze

Der graphify-Skill wurde gelesen. Es gibt keinen `graphify-out/graph.json`, keinen CLI-Aufruf und kein installiertes Python-Modul. Wegen des ausdrücklich beschränkten Schreibbereichs und Modell-/Delegationsverbots wurde keine Installation, kein repoübergreifender Scan und keine semantische Fremdmodell-Extraktion gestartet. Statt eines behaupteten generierten Graphen wurden die folgenden Kanten direkt an Imports/Aufrufen geprüft:

```text
Editor → useEditor → editor-command-queue → l8.editorUpdate
                                      → Rust editor_state → Backend.exec
ProjectWorkspace → execute(file.import) → file-dialogs → native Import
useExport → exportValidation/exportRequest → execute(renderQueue.export)
useEditor → project-checkpoint → workspace-sync → lokale Dokumente + Sync
Engine cmd/relink → importer.probe + jobs → Session.edit (Undo)
Engine cmd/essential → pro Instanz Overrides → Project/Comp
```

**Wichtige Integrationslücke:** `editor_state::update_frame` nimmt `Ok(_)` regulärer Befehle entgegen, gibt deren fachliche Rückgabe aber nicht vollständig ans React-Frontend weiter. Deshalb darf kein Konzept behaupten, ein fertiger Relink-Report sei schon über `execute()` verfügbar. Für Abfragen/Jobs vorhandenes `engineCall()`/Query verwenden; Mutationen über denselben Queue-/Dirty-/Undo-Weg. `file-dialogs.ts` kennt Relink/Collect nicht als native Dialogbefehle. Generische Befehlsausführung ersetzt keinen bedienbaren Kandidatendialog.

## F01 · Medien wiederfinden

**Aufgabe:** Eine fremde oder auf einem anderen Rechner gespeicherte Komposition wieder arbeitsfähig machen, ohne falsche Dateien einzusetzen. S01/S02 belegen die Aufgabe; S03 verlangt verständlichen Verwendungskontext.

**MVP:** Ein Dialog aus dem bestehenden Projektbereich bzw. derselben CommandPalette-Aktion. Ordner im nativen Picker wählen, vorhandenes `file.relinkFootage` mit `dryRun` ausführen, eindeutige Treffer samt Metadaten zeigen. Mehrdeutige Kandidaten und nicht unterstützte Quelltypen bleiben getrennt. Vor Anwendung Auswahl und Verwendungskontext prüfen; ein Undo für die eindeutigen Änderungen. Manuelle Duplikatauflösung erfolgt ausdrücklich pro Datei über den bestehenden Replace-Footage-Weg, nicht über heuristisches automatisches Matching.

**Nicht im MVP:** globale Dateisystemsuche, Hashindex, Cloudmedien, Fonts kopieren, PSD-Unterebenen automatisch zuordnen, komplette Übergabepakete, automatische Assetlöschung. Der Mockup-Fall `logo.svg` ist ein einfach importiertes Medium; spezielle Unterebenen/PDF-Seiten sind bewusst nicht enthalten.

**Akzeptanzkriterien:**

1. dryRun verändert keine Projektpfade und keinen Dirty-/Undo-Zustand. Eindeutiger Dateiname allein genügt nicht: Engine-Metadatenregeln bleiben erhalten.
2. Zwei Kandidaten mit gleichem Namen werden nie automatisch angewendet. Auswahl zeigt Pfad/Abmessungen/Dauer, Anwendung erfordert explizite Bestätigung.
3. Sequenzlücken und inkompatible Metadaten bleiben ungelöst, mit konkretem Grund. „Datei vorhanden“ behauptet keine vollständige Sequenz.
4. Projekt-/Medienänderung während Scan invalidiert den Plan. Abbruch/Lesefehler erzeugt keine Teilmutation.
5. Nach Anwendung bestätigen reale Enginepfade den Zustand; Undo stellt sie wieder her. Nicht gelöste Medien bleiben sichtbar.
6. Tastatur erreicht Ordneraktion, Kandidaten, Übernahme und Abbrechen; Status und Fehler werden angekündigt. Kein ausschließlich farblicher Status.

**Umsetzungseinstieg:** `src/editor/project/ProjectWorkspace.tsx`, `src/features/desktop/lib/file-dialogs.ts`, `src/editor/lib/engine.ts`; fachlicher Adapter unter project/lib, Hook unter project/hooks, Props/Ergebnis-Zod-Typen unter project/types. Native Grundlage `src-tauri/engine/crates/engine/src/cmd/relink.rs`, `cmd/relink_moved.rs`, `cmd/file_more.rs`. Erst Ergebnisvertrag und projektgebundene Jobabfrage, dann Dialog. **Zusätzliche Vertragsarbeit:** Die gemeinsame Übernahme eines eindeutigen Treffers und eines manuell bestätigten Duplikats im Mockup ist noch keine vorhandene Engine-Operation. Dafür braucht es einen revisionsgebundenen Zuordnungsplan mit atomarer Anwendung/Undo. Ohne diesen Vertrag muss das erste Inkrement ausschließlich eindeutige Treffer anwenden; manuelle Ersetzungen bleiben separate Undo-Schritte und dürfen nicht als gemeinsame Transaktion beworben werden. Vorhandene Tests in `host/tests/it/relink.rs` und Relink-Modultests erweitern, keine Such-Engine neu bauen.

**Werttest:** Nutzer soll bei drei fehlenden Assets erkennen, welches automatisch sicher ist und welches nicht. Beobachten: Zeit, falsche Zuordnung, verständliche Restliste. Nutzenhypothese, keine gemessene Zeitersparnis.

## F02 · Exportprüfung

**Aufgabe:** Vor einer langen Ausgabe bekannte Hindernisse mit Fundstelle sehen. Primärer Nutzen ist Fehlerprävention und handlungsfähige Diagnose, keine pauschale Qualitätsgarantie.

**MVP:** Innerhalb des bestehenden Exportdialogs ein Prüfschritt für gewählte Komposition, Zeitspanne und Ausgabeoptionen. Prüft erreichbare Medien, fehlende Fonts/Effekte und geschütztes Ausgabeziel; Expressions zunächst nur an explizit genannten Stichproben. Jeder Befund enthält Objekt und Grund, bei auflösbarer Medienfrage Verweis auf F01. Ergebnis ist an Projektrevision, Zielpfad und Renderoptionen gebunden. Geänderte Optionen invalidieren es.

**Nicht im MVP:** automatische gestalterische Qualitätskontrolle, Echtzeit-Audiosync-Prüfung, alle Frames rendern, fremde Renderfarmen, Garantien zu freien Gigabytes oder korrekten Fonts ohne echte Backendantwort. Exportgröße höchstens als Schätzung kennzeichnen. Keine zweite Render Queue.

**Akzeptanzkriterien:**

1. Bekannte fehlende Abhängigkeit der Zielkomposition und geschützter Ausgabequellpfad verhindern Start mit klarer Abhilfe.
2. Unbenutzte Projektmedien blockieren nicht ohne belegte Abhängigkeit. Expressionbasierte Referenzen können unbekannt sein; „Verwendung unklar“ ist Warnung und kein falsches „sicher unbenutzt“.
3. Fonts zeigen angefragte Familie und tatsächlich aufgelösten Ersatz. Ersatzbestätigung ist bewusste Änderung mit Undo, nicht stilles „Reparieren“.
4. Prüfung zeigt ihren Umfang: z. B. Medien/Fonts vollständig nach Referenzgraph, Expressions bei 0/6/12 s. Ungeprüfte Zeiten bleiben offen.
5. Projektwechsel, Edit, Ziel- oder Optionsänderung macht Ergebnis ungültig. Queuejob referenziert den geprüften Stand.
6. Fehler beim Prüfen hat Wiederholen/Abbrechen, Scan ist abbrechbar. Erfolg sagt „keine bekannten Blocker in diesem Prüfbereich“, nicht „Video korrekt“.

**Umsetzungseinstieg:** `src/editor/export/hooks/use-export.ts`, `export/lib/export-settings.ts`, bestehender `ExportDialog`; Resultatmodell und Validator in export/types bzw. export/lib. Native Queries `file.findMissing {what: footage|effects|fonts}`, `file.checkOutput {path}`, `footage.check`, `expr.errors {comp,time}` sind Grundlagen, aber überwiegend projektweit bzw. punktuell. Zuerst transitive Abhängigkeitsauflösung plus Kennzeichnung nicht statisch auflösbarer Referenzen spezifizieren. In `editor_state.rs` Ergebnisdurchleitung/Queries passend trennen. Engine-Grenzfälle gegen generierte Fixtures testen.

## F03 · Geprüfte Textvarianten

**Aufgabe:** Aus einer festen Motion-Vorlage mehrere Textfassungen liefern, ohne jede Komposition manuell zu duplizieren und ohne dass Daten zwischen Vorschau und Render wechseln. S04/S05 sind konkrete Bedarfssignale; D02/D03 reduzieren den Differenzierungsanspruch.

**MVP:** Bestehende Essential-Graphics-Textparameter auf CSV-Spalten abbilden. Ein Format, eine Vorlage, maximal zunächst 50 Zeilen als Produktlimit-Hypothese. Matrix zeigt Text, ID, Dateiname und Status; Auswahl aktualisiert echte Vorschau. Leere Pflichtwerte, doppelte IDs/Zieldateien und Überlauf markieren. Fehlerhafte Zeilen korrigieren oder explizit ausnehmen. Vor Queue-Übergabe Daten/Templateversion materialisieren; pro Variante definierter Projekt-/Parameterstand.

**Nicht im MVP:** Google-Sheets-Verbindung, Übersetzung, KI-Copywriting, responsive Layout-Engine, Logo-/Bildtausch, automatisches Reframing, stilles Textverkleinern, 100.000-Zeilen-Batch. Long-Text-Warnung im Mockup ist eine illustrative Zeichenregel, keine echte Textmetrik.

**Akzeptanzkriterien:**

1. Zwei Zeilen mit unterschiedlichen Textwerten produzieren zwei unterscheidbare Ausgaben; Vorlage bleibt unverändert. Queuefehler einer Zeile beschädigt keine andere.
2. CSV wird an der Grenze validiert (Header, UTF-8/BOM, Quotes, Delimiter, Zeilenumbrüche). Keine Expressionausführung aus Tabellenwerten.
3. Vorschau, Validierung und Ausgabe verwenden denselben materialisierten Text- und Fontstand. Änderung der ursprünglichen Datei beeinflusst gestartete Jobs nicht.
4. Eindeutige stabile Varianten-ID bestimmt Ausgabename; Duplikate blockieren. Kein Überschreiben existierender Quelldateien.
5. Überlauf kann pro Zeile geprüft/korrigiert werden; ausgeschlossene Zeilen erscheinen im Abschlussbericht. Beim MVP keine automatische Designänderung.
6. Rücknahme vor Queueübergabe verwirft Entwurf; finaler Übergabeschritt ist atomar. Nach Abbruch ist klar, welche Jobs nie gestartet wurden.

**Umsetzungseinstieg:** Engine `cmd/essential.rs` (`essential.list`, `essential.instance`, `essential.set`), `cmd/file.rs` Datenimport, `render_queue.rs` (Jobs besitzen Projektsnapshot) und `cmd/batch.rs`. **Offene Architekturfrage:** Wie erhält jeder Queueeintrag einen eigenständigen materialisierten Stand, ohne die aktive Vorlage nacheinander zu überschreiben? Der vorhandene Snapshot eines laufenden Jobs allein beweist dies nicht. Zuerst Prototyp mit zwei Zeilen und unabhängigem Undo-/Renderzustand, danach React-Feature unter editor/variants mit eigenen hooks/lib/types. Vorhandene Export-/Queueansicht wiederverwenden.

## Recherche- und Verdichtungsrunden

**Runde 1:** Bestandsaufnahme, primäre Beschwerden aus mehreren Produkten, vorläufige Cluster Medienübergabe, Rendervertrauen, Varianten. Ursprüngliche Kandidaten Relink/Collect/Proxy als potenziell neue Funktionen geprüft. Dateien früh gespeichert.

**Runde 2:** Direkte Engine-Lektüre widerlegt Neuheit; S03 relativiert Fehlend-Warnungen; D01 bestätigt etablierte Konkurrenzlösung. D02/D03 zeigen Datenrendering inklusive Namensgenerator in Cavalry. S06 begrenzt Auto-Reframe. S08 und S12 ergänzen aktuelle konkrete Zuverlässigkeitsberichte. S10 enthält 2026-Testbuilds und Korrekturen, weshalb ein neuer Lottie-Exporter aus dem Backlog entfernt wird. S07 rechtfertigt kein pauschales l8editor-Fontproblem.

**Hypothesen, die offen bleiben:** Nutzer bevorzugen integrierte Prüfung gegenüber externer Ordnerorganisation; Fehlervermeidung rechtfertigt F03-Komplexität; ausreichende Referenzauflösung ist ohne alle Frames möglich. Nicht durch Forenhäufigkeit entscheiden, sondern anhand echter Aufgaben testen.

## Mockups und Verifikation

Drei isolierte HTML-Dateien unter `mockups/`; Quellkomponenten und reproduzierbarer Bundler ebenfalls dort. Reale `Button`- und `Input`-Komponenten werden eingebunden, Tailwind-Klassen daraus kompiliert, Inter-Font und L8-Tokens eingebettet. Keine direkte alternative Button-/Input-Basis, keine native Selectbox, kein externer CDN-/API-/Dateisystemzugriff. Ein React-Baustein pro eigener Datei, Typen separat. Keine neuen Bewegungsanimationen, damit der Prototyp keine abweichende Motion-Sprache etabliert.

Das folgende Prüfprotokoll beschreibt ausschließlich die fertigen Mockups. Die produktive Desktop-Anwendung wird durch diese Recherche nicht verändert und nicht als funktionierender End-to-End-Nachweis ausgegeben.

### Abgeschlossene Prüfungen am 14.11.2026

- `bun run typecheck`: erfolgreich; generierte Routen unverändert.
- Isolierte TypeScript-Prüfung: `bunx tsc --project .feature-research/2026-11-14/mockups/tsconfig.json --noEmit` erfolgreich. Wichtig: Der normale Projekt-Typecheck schließt diesen Forschungsordner nicht ein.
- `bun run test src/components/ui/button.test.tsx src/components/ui/input.test.tsx`: 9 Tests in 2 Dateien bestanden.
- `node .feature-research/2026-11-14/mockups/verify.mjs`: 6 Gruppen bestanden; alle 15 Testzustände plus 3 Abläufe. Prüft u. a. deaktivierte Startaktionen, bewusstes Zuordnen, Undo, Scanabbruch ohne falschen Erfolg, Renderstand-Invalidierung, Textkorrektur/Leerwert und Ausschluss.
- `html_preview`: drei Konzepte bei 390 und 728 px, keine Konsolenmeldungen. `review_design`: alle drei bei 1440 px. Sichtprüfung von Lesbarkeit, Padding, Umbruch und Überlagerungen. Nachgebessert: kürzere Aufgabenüberschriften, schmaler Auswahlindikator, geringere Textgröße im schmalen Variantenbild, Kandidatenillustrationen und Rückkehr aus abgebrochenem Scan in den vorherigen Befund.
- `git diff --check`: erfolgreich; ausschließlich Dateien im vorgegebenen Forschungsordner verändert.

**Bewusste Grenzen:** Kein Produkt-Build (`bun run build`), keine Rust-Prüfungen und kein nativer End-to-End-Test, weil keine Produkt-/Build-/Rustdateien geändert wurden. Mockup-Bundles wurden gebaut und ausgeführt. Screenshotprüfung und jsdom testen diese Konzepte, nicht Enginezuverlässigkeit. Tastatursemantik stammt aus Produktionscontrols; eine vollständige manuelle Screenreader-/Tabreihenfolgeprüfung wurde nicht durchgeführt. Der echte CSV-/Font-/Medienpfad bleibt Konzept. Graphify war nicht installiert; Codebeziehungen wurden direkt geprüft, kein generierter Graph behauptet.

### Konkreter nächster Rechercheauftrag für die Koordination

1. Aktuelle Primärberichte (2025/2026) zu mehrdeutigen gleichnamigen Medien und beschädigten Bildsequenzen suchen; erfolgreiche Konkurrenzlösungen ausdrücklich mitprüfen.
2. Mit fünf Motion-Designern Übergabe von Projekten mit externem Assetlaufwerk beobachten: Welche Info fehlt bei Zuordnung, wie oft reicht Ordnerwahl, wann muss Inhalt visuell verglichen werden?
3. Drei reale, anonymisierte Textvariantenjobs auf notwendige Parameter/Layouts untersuchen. Ob „fester Renderstand“ wirklich den Unterschied macht, ist wichtiger als CSV-Import als solcher.
4. Native Contracts nur lesend/mit synthetischen Fixtures evaluieren: Jobs/Resultatdurchleitung, transitive Comp-Referenzen und zwei unabhängige Queue-Snapshots. Danach Aufwand von F01–F03 neu schätzen.
