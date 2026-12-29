# UX-Umbau: stabiler Motion-Arbeitsplatz

Stand: 2. November 2026. Auftrag: Reload-Gefühl beseitigen, vertraute Editor-Abläufe schaffen und breit testen. Unabhängiges Code-Audit mit Claude Opus 5.5, Effort High; Umsetzung und Gegenprüfung in der laufenden Tauri-WebView.

Nachtrag vom 22. Dezember 2026: Die Vorschau wurde ersetzt. „RAM-Vorschau“ und „Preview-Cache“ in dieser Liste meinen die alte Pipeline. Heute hängt der Cache je Bild nur vom Inhalt ab, deshalb verwirft auch eine Bearbeitung nur die geänderten Bilder: [Vorschau-Rendering](preview-performance.md).

## Arbeitsmodell und Entscheidung

Drei Richtungen wurden abgewogen: ein geführter Assistent, eine räumliche Canvas-Oberfläche und ein dauerhaft sichtbarer Panel-Arbeitsplatz. Gewählt ist der Panel-Arbeitsplatz: Projekt/Medien, Kompositionsviewer, Ebenen-Timeline und kontextbezogene Eigenschaften. Er passt zur vorhandenen Engine und reduziert den Umstieg von einem Motion-Editor. Ein Vergleich mit tatsächlich geöffneten After-Effects-, Effectcraft- oder Palmier-Pro-Versionen wurde nicht durchgeführt; die Bewertung betrifft das vertraute Arbeitsmodell.

Ein Frame-Schritt ist kein Seitenwechsel. Ein Speichern ist keine Änderung am Bild. Ein Reconnect ist keine neue Sitzung. Ein Reiterwechsel darf keinen Entwurf verwerfen.

## Befunde

- Wert-, Keyframe- und Zeitdaten in React-Keys ersetzten Eingabefelder und zerstörten Fokus.
- Kompositionsformulare wurden nach jeder Übernahme komplett ersetzt.
- Timeline- und Projekt-Reiter verloren Zustand beim Wechsel.
- Timeline-Queries ersetzten beim Seek bestehende Eigenschaften durch einen Ladehinweis; die Wiedergabe erzeugte unnötige Property-Queries pro Frame.
- Der globale Busy-Zustand deaktivierte auch rein lokale Navigation und fokussierte Eingabefelder.
- Gleichzeitige Befehle wurden still verworfen. Selbst Speichern invalidierte die RAM-Vorschau.
- Das Schließen einer Komposition entfernte auch das Projekt und alle Medien aus der Oberfläche.
- Einstellungen und vorübergehende Auth-Zustände konnten den Editor vollständig aus dem React-Baum entfernen.
- Tab war global als Engine-Kürzel belegt; Cmd/Strg+F konnte ein unsichtbares Feld treffen.
- Nicht implementierte Oberflächenbefehle öffneten Parameter-JSON statt einer passenden Funktion.
- Der native Undo-Menüpunkt erreichte die Engine nicht.
- Ebenenbalken sprangen beim Loslassen kurz zur alten Position zurück.

## Aufgaben und Abnahmekriterien

### Stabilität und Daten

- [x] S01 Stabile Property-Identität: dieselben DOM-Felder nach Wert-/Keyframe-Updates.
- [x] S02 Skalare Entwürfe nach Undo und Seek synchronisieren.
- [x] S03 Vektorwerte und unvollständige Zahlen ohne Remount synchronisieren.
- [x] S04 Kompositionseinstellungen ohne Fokusverlust aktualisieren.
- [x] S05 Projekt-Reiter behalten Suche und Textentwürfe.
- [x] S06 Timeline-Reiter behalten Zoom, Suche und aufgeklappte Bereiche.
- [x] S07 Inaktive gemountete Reiter sind unsichtbar und inert.
- [x] S08 Vorige Property-Daten beim Seek anzeigen; veraltete Werte bis zum Query-Ergebnis schreibschützen.
- [x] S09 Property-Queries an Editorzeit statt an jeden Playback-Frame binden.
- [x] S10 Gleichzeitige Befehle serialisieren, aufeinanderfolgende ausstehende Seeks zusammenfassen.
- [x] S11 Speichern erhält den Preview-Cache; abgebrochene Dateidialoge invalidieren ihn nicht vorzeitig.
- [x] S12 Native Befehlsregistrierung bleibt während Engine-Operationen verfügbar.
- [ ] S13 Auth-Reconnect erhält die Sitzung; tatsächliche Abmeldung und Benutzerwechsel bleiben isoliert.
- [ ] S14 Wechsel zu Einstellungen und zurück erhält Editor-DOM und Zustand; verborgener Editor erhält keine Eingaben.
- [ ] S15 Kompositionswechsel A → B → A stellt Timeline-Zustand wieder her.
- [ ] S16 Renderfehler eines Panels isolieren; lokaler Retry ohne Verlust anderer Panels.

### Bedienung

- [x] U01 Inspector und Timeline übernehmen Werte bei Enter und Feldwechsel.
- [x] U02 Auswahlwerte werden unmittelbar übernommen.
- [x] U03 Fehlgeschlagene Übernahmen behalten den Entwurf und zeigen einen Fehler.
- [x] U04 Während einer Verarbeitung bleiben numerische Felder fokussierbar und schreibgeschützt.
- [x] U05 Disclosures und lokale Projekt-Auswahl bleiben während Verarbeitung bedienbar.
- [x] U06 Gesperrte Ebenen sind auch im Inspector schreibgeschützt.
- [x] U07 „Neue Ebene“ direkt in der Timeline, mit sechs tatsächlichen Engine-Aktionen.
- [x] U08 Native Dateiauswahl direkt über „Importieren …“.
- [x] U09 Speichern direkt im Header mit Dirty-Zustand.
- [x] U10 Animationsvorlagen einklappen; Eigenschaften bekommen Vorrang.
- [x] U11 Aktiven Shortcut-Filter benennen und über „Alle anzeigen“ zurücksetzen.
- [x] U12 Projekt und Medien bleiben ohne offene Komposition sichtbar.
- [x] U13 Tab bleibt für die Fokusnavigation frei.
- [x] U14 Panel-spezifische Tastaturbefehle beachten ihren Fokusbereich.
- [x] U15 Cmd/Strg+F zeigt den Projekt-Reiter und fokussiert dessen sichtbare Suche.
- [x] U16 Nicht unterstützte Frontend-Befehle öffnen kein JSON; unterstützte Viewer-Befehle bleiben direkt bedienbar.
- [x] U17 Natives Rückgängig/Wiederholen an die Engine weiterleiten; Textfeld-Undo bleibt Textfeld-Undo.
- [x] U18 Layer-Drag bleibt bis zur Engine-Bestätigung an der Zielposition.
- [ ] U19 Verstellbare Panelgrößen mit Tastaturbedienung und gespeicherter Aufteilung.

### Prüfung

- [x] T01 Ausgangszustand mit vollständiger Vitest-Suite prüfen; vorhandene Fehler festhalten.
- [x] T02 Regressionstests prüfen DOM-Identität, Fokus, Entwürfe und tatsächlich gesendete Befehle.
- [x] T03 Native UX-Prüfung in einer separaten, wegwerfbaren Engine-Sitzung anlegen.
- [ ] T04 Vollständige Suite nach Integration aller Änderungen wiederholen.
- [x] T05 Typecheck und Produktionsbuild erfolgreich abschließen.
- [x] T06 Rust-Menüänderung mit Rust-Prüfungen validieren.
- [ ] T07 Aktuelle Desktop-Screenshots in mehreren Fenstergrößen prüfen und Befunde korrigieren.
- [ ] T08 Nur eigene Änderungen nach Diff-Prüfung committen.

## Prüfverfahren

`bun run test` prüft die gesamte vorhandene Suite. Zusätzliche Tests prüfen die tatsächliche Identität von Inputs nach Updates, Query-Übergänge, Befehlsreihenfolge, Shortcuts, Sperren, Tab-Isolation und native Befehlsweiterleitung.

Für die native Prüfung:

```sh
L8_PREVIEW_BENCHMARK_URL=http://localhost:1420/scripts/ux-qa.html \
  cargo run --manifest-path src-tauri/Cargo.toml --example preview-benchmark -- --inspect
```

Voraussetzung ist der laufende Vite-Server (`bun run dev`). Diese Prüfung erzeugt ein eigenes Projekt in einer separaten Engine-Sitzung. Sie arbeitet nicht am geöffneten Nutzerprojekt. Sie prüft reale Property-Übernahmen und Seek, tatsächliche Reiterwechsel, Ebenenerstellung, Undo/Redo und das Schließen der letzten Komposition. Ergebnisse erscheinen als `PREVIEW_CASE` und `PREVIEW_WEBVIEW`. Ein vorhandener Demo-Projektstand in der eigentlichen App bleibt davon unberührt.

Ohne Zusatz läuft der Grundablauf. `?scope=<name>` prüft einen Bereich, zum Beispiel `gradient`, `transitions`, `scene3d`, `playback`, `project-usage`, `layout` oder `navigation`. Endet ein Bereich mit `…Ready`, ist er bestanden und bleibt für Screenshots offen. `&debug` hält das Fenster nach einem Fehler offen; `stack` nennt die Stelle im Skript.

Bereiche mit Dateien brauchen einen eigenen Wegwerf-Ordner, dessen Name mit `l8-qa-` beginnt, unter `/tmp` oder im Windows-Temp-Ordner:

| Zusatz | Bereiche | Erwartete Dateien |
| --- | --- | --- |
| `&folder=` | `workspace`, `drafts`, `safety`, `view-state`, `jobs`, `project`, `start`, `file-dialogs` | `exports/QA_Audio_wav.wav` für `workspace` |
| `&folder=` | `export`, `queue`, `audio` | `QA_Protected_h264.mp4`; ein Ordner namens `blocked.mp4`; `native-dialogs/Überprüfung α.png`, `native-dialogs/QA audio.wav` und `Tracking fixture.mp4` (ohne Ton) |
| `&fixture=` | `tracking`, `tracking-cancel`, `keyframe-density` | ein Video, für die letzten beiden mindestens 300 Sekunden |
| `&project=` und `&fixture=` | `overview`, `files` | `Corrupt.ecproj`, `Binary.ecproj`, `Unreadable.ecproj`, `Unsupported.xyz` und `Corrupt.png` daneben, dazu ein gültiges Bild |

`layout` meldet `layoutResizeRequested` und wartet, bis das Fenster schmaler oder breiter ist (`compact` 1050, `stacked` 880, `narrow` 620, `desktop` 1440 px). `effects` und `addons` prüfen jede Vorlage einzeln und brauchen ein bis zwei Minuten.

## Grenzen der Bewertung

Windows-WebView2, echte Offline-/Ruhezustandswechsel und ein Produktions-Login müssen separat auf der jeweiligen Umgebung geprüft werden. Code- und Mocktests ersetzen diese Laufzeitbedingungen nicht. Größere neue Engine-Funktionen wie ein Graph-Editor, ziehbare Keyframes oder hochauflösende adaptive Renderstufen waren zu diesem Stand eigenständige Produktarbeit und werden hier nicht als bestehende Funktionen dargestellt.

## Regeln für einheitliche Panels

Gemeinsame Bausteine statt Einzelwerte. `src/brand/ui-consistency.test.ts` prüft die Regeln, die sich automatisch prüfen lassen.

| Bereich | Regel | Quelle |
| --- | --- | --- |
| Panel | `studio-panel` mit höchstens einer Kopf- und einer Fußleiste (`studio-panel-bar`), beide `--l8-panel-bar` hoch | `src/brand/controls.css` |
| Felder und Buttons | Höhe, Schrift und Innenabstand nur über `--l8-control-*`. Editor und Popover sind kompakt (24 px), Dialoge groß (32 px) | `src/brand/tokens.css`, `ui/input`, `ui/button`, `StudioSelect` |
| Zahlenfelder | Anzeige mit höchstens drei Nachkommastellen (unter 1 vier), der gespeicherte Wert bleibt genau. Eigenschaften runden über `displayedNumber`, andere Felder über `RoundedNumberInput` | `src/lib/displayed-number.ts`, `src/components/interaction/RoundedNumberInput.tsx` |
| Farbfelder | `Input type="color"` hat überall dieselbe runde Form und denselben Fokusrahmen. Lokal nur die Breite setzen | `src/brand/controls.css` |
| Karten in der Bibliothek | Ohne Rahmen, gewählt mit `--l8-key-active`, lange Namen brechen um | `effect-library.css`, `transitions.css`, `addons.css` |
| Text markieren | Beschriftungen im Editor sind nicht markierbar, damit Ziehen nichts markiert. Felder, Tabellenzellen, Code, Notizen und Meldungen bleiben es | `src/editor/workspace.css` |
| Checkbox | Immer `ui/checkbox`, auch für „teilweise gewählt“ | `src/components/ui/checkbox.tsx` |
| Dialog | `DialogContent` mit `size="sm"`, `"md"` oder `"lg"`, alle Aktionen in `DialogFooter`: Bestätigung oder Hinweis links, dann „Prüfen“, dann die Hauptaktion. Keine eigenen Breiten, Innenabstände oder `<dialog>`-Elemente. Der Fokus geht beim Schließen von selbst zum Auslöser zurück, auch aus Menüs und der Befehlspalette | `src/components/ui/dialog.tsx` |
| Befehlsname | Palette, Menü, Kürzelliste und Dialogtitel lesen denselben Namen aus `EDITOR_COMMAND_LABELS` | `src/editor/lib/editor-command-labels.ts` |
| Formular | `studio-form`, `studio-fields`, `studio-field`, `studio-confirm`, `studio-note`, `studio-error`, `studio-table`, `studio-scroll`, `studio-code` | `src/brand/forms.css` |
| Popover | Rahmen, Schatten und kompakte Dichte kommen aus `PopoverContent` | `src/components/ui/popover.tsx` |
| Aufklappen | `MotionDisclosure`, kein natives `<details>` in Panels und Dialogen | `src/components/interaction/MotionDisclosure.tsx` |
| Umschalter | Mehrere sich ausschließende Optionen als `data-studio-control="segmented"` mit `aria-pressed` | `src/brand/controls.css` |
| Symbole | Größe kommt vom Button: 14 px in kompakten Leisten, 12 px bei `icon-xs`, 16 px in der Kopfzeile | `src/components/ui/button.tsx` |
| Enge Fenster | Container-Abfragen `viewer`, `timeline` und `inspector` statt Fensterbreiten. Unwichtiges ausblenden, nichts überlappen lassen | `src/editor/workspace.css` |
| Wörter | Ein Wort je Ding, wie im Glossar: Abspielkopf, Keyframe, Vorlage, Rückgängig, API-Key, „Die KI“. `glossary-coverage.test.ts` meldet die abgelösten Wörter | `src/components/glossary/lib/glossary.json` |
| Auswahllisten der Engine | Werte zeigt `optionLabel`, Füllmethoden `blendModeLabel`. Namen aus dem Projekt bleiben unverändert. Namen und Auswahlwerte der Effekte lädt `loadEffectLabels` nach dem Start nach, damit sie den Startteil nicht vergrößern. `effect-labels.test.ts` meldet fehlende | `option-labels.json`, `effect-labels.json` in `src/editor/inspector/lib` |
| KI-Chat | Breite nur über `--l8-chat-width`. Bis 1300 px liegt er im Editor über den Eigenschaften, auf Startseite und in Einstellungen steht er daneben. Er schließt sich, wenn eine Führung startet | `src/features/ai-chat/ai-chat.css`, `use-guide-view.ts` |
| Übereinander | Chat 30, Dialoge und Hinweise 50, Führung 90, Befehlspalette 100, Tooltips 110 | `ui/tooltip`, `guide.css` |
| Fortschritt | Natives `<progress>` ohne eigene Farben und Höhen | `src/brand/controls.css` |
| Bewegung | `useReducedMotion` aus `@/hooks/use-reduced-motion`, nie direkt aus `motion/react` | `src/hooks/use-reduced-motion.ts` |
| Farbe, Schriftgröße, Radius | Nur Tokens. Farben, die Projektinhalt sind (zum Beispiel Ebenenfarben), stehen in TypeScript | `src/brand/tokens.css` |

### Zeitachse und Keyframes

- Jede Position auf einer Zeitachse kommt aus `timelinePercent` in `src/editor/timeline/lib/timeline-scale.ts`: Lineal, Abspielkopf, Ebenenbalken, Clips, Keyframes, Schnittvorschau.
- „Ebenen“ und „Spuren“ benutzen dasselbe Lineal (`TimelineNavigation`) und denselben Abspielkopf (`TimelinePlayhead`). Neue Ansichten übernehmen beides.
- Während der Wiedergabe zeichnen nur Abspielkopf und Zeitregler neu. Sie lesen die laufende Zeit mit `useTimelinePosition`; Ansichten, Zeilen und Clips abonnieren sie nicht selbst.
- Ansichtseigene Werkzeuge kommen über `TimelineTools` in die Kopfleiste. Die Fußleiste enthält links die Angaben zur Auswahl und rechts den Zoom.
- Der Zeitbereich hat links und rechts den Rand `--layer-time-gutter`, damit Rauten am ersten und letzten Frame ganz sichtbar sind. Elemente mit Zeitposition liegen in `.layer-time-cell` oder `.timeline-track-clips`; Mauspositionen immer gegen deren Rechteck umrechnen.
- Rauten kommen immer aus `KeyframeMarker`.
- Kurze Linealstriche liegen immer auf ganzen Frames, jede Beschriftung auf einem solchen Strich.
- Keyframe-Rauten sitzen senkrecht in der Zeilenmitte und waagerecht auf der Mitte der Abspielkopf-Linie.
- Blenden und Übergänge zeichnet in beiden Ansichten `ClipEdges` (`src/editor/transitions/`). Position und Breite sind Anteile des Clips, der Abspielkopf löst dort kein Neuzeichnen aus.
- Zeilenhöhen stehen nur in `--layer-row-height`, `--layer-top-height`, `--timeline-track-height` und `--timeline-clip-height`.
