# Prüfbelege

12 Tests für Renderqueue und Pfadplanung sowie `bun run typecheck` bestanden. Produktionsbuild mit ausdrücklich synthetischer öffentlicher Convex-/Appwrite-Konfiguration bestanden; dies prüft keine Anmeldung oder Live-Integration. `queue-destinations.png` zeigt die echte RenderQueuePanel-Komponente in `tests/browser/render-queue.html` mit synthetischen Queuejobs und lokaler Bridgefixture. Kein nativer Export oder Dateizugriff ausgeführt.

## Mediennutzung · F06

`project-usage.png` (hell, 320 px Panel) und `project-usage-narrow-dark.png` (dunkel, 260 px Panel) zeigen die echte `ProjectWorkspace`-Komponente über `tests/browser/project-usage.html`. Geprüft: Zählerausrichtung einschließlich Null und drei Stellen, Ellipse langer Namen, Ordner und unbekannte Zahlen ohne Zähler sowie keine horizontale Überlagerung. Die Daten und die Thumbnail-Bridge sind synthetisch; dies ist kein Screenshot eines geöffneten nativen Projekts. Die direkte Enginezählung einschließlich Quellwechsel und Undo wird separat durch den nativen `editor_state::tests`-Integrationstest geprüft.

## Öffnungshinweise · F07

`project-open.png` zeigt den kompakten Hinweis in Hell; `project-open-details-narrow-dark.png` zeigt die aufgeklappten Details im schmalen dunklen Layout. Die echte `ProjectOpenNotice`-Komponente läuft unter `tests/browser/project-open.html` mit ausdrücklich synthetischen Metadaten. Geprüft sind Abstände, Textumbruch, Disclosure und fehlender horizontaler Überlauf. Kein natives Projekt wurde für diese Screenshots geöffnet. Native Tests öffnen separat temporäre echte Projektdateien und prüfen Reparatur-/Versionsdaten, erneutes Öffnen/Revert und unveränderte Quelldateien. Die React-Integration prüft den Reset bei wiederverwendetem Pfad und neuer Projektgeneration.

## Lottie-Exporthinweise · F09

`lottie-export.png` zeigt den kompakten Hinweis in Hell; `lottie-export-details-narrow-dark.png` zeigt die Originalwarnungen mit Ebenennamen und Ausgabepfad im schmalen dunklen Layout. Die echte `LottieExportNotice`-Komponente läuft unter `tests/browser/lottie-export.html` mit synthetischen Exportdaten; für die Screenshots wird kein Export ausgeführt. Die native Integration exportiert separat temporäre JSON- und `.lottie`-Dateien und prüft tatsächliche Bytes, Originalwarnungen, leere Listen und Schreibfehler. Die React-Prüfungen decken neue/verspätete Exportaktionen, Projekt-/Checkpoint-Wechsel, Zielpfadabweichung, Fehler und Abbruch ab.

## Versionsanteil · F11

`version-template.png` zeigt die opt-in Namensvorlage im unveränderten bestehenden `ShortcutDialog`. `version-template-error-dark.png` zeigt die deutsche Versionsvalidierung direkt im offenen Dialog. Beide Aufnahmen kommen aus `tests/browser/version-template.html` mit synthetischer Aktion; es wird dabei kein Projekt geändert oder Render gestartet. Geprüft sind Textumbruch, Abstände, vorhandene Button-/Input-Primitives und fehlender horizontaler Überlauf. Native Integrationsprüfungen sichern separat Vorschau, Undo, Projekt-Roundtrip, drei tatsächliche PNG-Ausgabedateien sowie die Ablehnung fehlender Versionswerte.

## Schreibrichtung · N14

`text-direction.png` zeigt gemischte Absatzrichtungen im hellen 320-px-Inspector; `text-direction-narrow-dark.png` zeigt die gewählte Richtung Rechts nach links im dunklen 280-px-Inspector. Beide zeigen die echte `PropertyField`-/`TextDocumentInput`-Komponente unter `tests/browser/text-direction.html` mit ausdrücklich synthetischen Daten. Kontrolliert wurden Abstände, Beschriftungen, Ausrichtung und fehlender horizontaler Überlauf. Die bestehende StudioSelect-Auswahl wurde per Maus und Tastatur bedient und der resultierende Dokumententwurf auf Text-/Stilerhalt geprüft. Native Tests sichern separat beide Richtungen, den tatsächlichen Dokument-/Befehlsvertrag, Undo/Redo, Textkeys, ungültige Werte und Datei-Roundtrip ab. Keine native GUI-/BiDi- oder Interpunktionsabnahme.

## Panelgrößenprofile · N33

`layout-profiles.png` zeigt den bestehenden EditorToolbar und EditorLayout mit geöffnetem Profil-Popover in Hell (1440 px). `layout-profiles-narrow-dark.png` zeigt die schmale gestapelte Ansicht in Dunkel (390 px), mit gesperrtem Erfassen/Anwenden und lesbarem Hinweis. Die laufende Fixture `tests/browser/layout-profiles.html` verwendet die echten Komponenten und ausdrücklich synthetische Panelinhalte. Zwei Profile wurden über die Oberfläche gespeichert und per Tastatur veränderte Größen ausdrücklich wiederhergestellt; alle drei angezeigten und persistierten Größenstände stimmten mit dem gewählten Profil überein. Ein zusätzliches Testprofil mit 0/100-Proportionen wurde angewendet: bestehende Pixel-Minima und 40%-Maxima blieben wirksam, danach wurde es wieder gelöscht. Kein horizontaler Überlauf bei 1440/390 px. Größen, Abstände, Ausrichtung, Fokus und Popover-Ränder visuell geprüft. Keine native Desktop-GUI-End-to-End-Abnahme.

## Expressiontexte · N03

`expression-search.png` (hell, 900 px) und `expression-search-narrow-dark.png` (dunkel, 390 px / 366 px Palette) zeigen die echte bestehende CommandPalette mit dem neuen Suchvertrag unter `tests/browser/expression-search.html`. Suchantworten und Navigation sind in dieser Fixture ausdrücklich synthetisch; native Zustände werden separat getestet. Kompositionsnamen, Layer und lange Eigenschaftspfade bleiben durch Umbruch lesbar; kein horizontaler Überlauf. Auswahl per Tastatur, deaktivierte Expressions als navigierbare Fundstellen, Leer-/Fehleranzeige und erneutes Suchen wurden im Browser bedient. Bestehende Tokens, Buttons, Input und Motion-Verhalten bleiben erhalten. Kein Screenshot eines geöffneten nativen Projekts und keine Desktop-GUI-E2E-Abnahme.


## Eigene Effektstartwerte · N32

`effect-values.png` (hell, 900 px) und `effect-values-narrow-dark.png` (dunkel, 390 px) zeigen echte EffectsPanel-/Inspector-Komponenten unter `tests/browser/effect-values.html` mit synthetischen Bibliotheksdaten. Geprüft: vorhandenes Effektmenü mit Speicheraktion, lesbarer Zielname, lange Pfade, Fehlerzeile mit gesperrtem Anwenden, Tastaturnavigation, Umbruch und kein horizontaler Überlauf. Browseraufnahmen führen keine Datei- oder Projektänderungen aus. Native Tests prüfen separat echte temporäre .ecpreset-/Prefs-Dateien, Neustart, Vor-Expression-Werte am Abspielkopf, neuen Effekt, Erhalt bestehender Eigenschaften/anderer Ebenen, Undo/Redo und Fehler. Native Speicherdialog-/Desktop-GUI-E2E-Abnahme und Release-Build bleiben offen.


## Nur XY-/XYZ-Werte · N12

`vector-values.png` (hell, 900 px) und `vector-values-narrow-dark.png` (dunkel, 390 px) zeigen den echten PropertyPanel-/PropertyField-Inspector unter `tests/browser/vector-values.html`. Die native Bridge und die Zielmutation sind in dieser Fixture ausdrücklich synthetisch; kein Projekt wird geöffnet oder verändert. Über das vorhandene Feldmenü wurden XYZ-Werte kopiert, die Zielebene gewählt und nur Werte eingesetzt. Drei neue Feldwerte, ein vorhandener Key und die bestehende Expression bleiben sichtbar. Geprüft wurden Menü, Tastaturbedienung, projektgebundene Kopie, Erfolgszeile, Abstände/Umbruch und fehlender horizontaler Überlauf. Eine zu schmale Rückmeldung wurde als eigene Zeile korrigiert. Native Tests sichern separat echte Session-Befehle, XY/XYZ-Dimensionen, unveränderte Keydaten/Expressions, Abspielkopf-/Layerzeit mit positivem/negativem Stretch und Off-Frame-Key, Undo/Redo und Projektserialisierung. Keine manuelle native IPC-/Desktop-GUI-E2E-Abnahme.


## Farbkontext der Quelle · N13

`source-color.png` zeigt das vorhandene Projektpanel mit geöffneter Farbkontext-Disclosure und fehlendem Quellprofil in Hell (900 px). `source-color-proxy-narrow-dark.png` zeigt Proxy-/Originalprofil getrennt im schmalen dunklen Panel (390 px). Die echte ProjectWorkspace-/SourceColorContext-Oberfläche läuft unter `tests/browser/source-color.html`; native Antworten sind ausdrücklich synthetisch, keine Datei-/Projektänderung. Quellenwechsel, Angaben zu sRGB-Annahme/Preserve RGB/Arbeitsraum und die Grenze der zusätzlichen Viewer-Umrechnung wurden geprüft. Der Lesebereich ist per Tab erreichbar und mit End bis zu den unteren Angaben scrollbar; Abstände, Umbruch, Fokus, Footer und fehlender horizontaler Überlauf wurden visuell geprüft. Native Sessiontests prüfen separat Profile, Interpretation/Projektsetting-Kommandos, Proxy/Undo, unbekanntes Anzeigeprofil und unveränderten Projekt-/Auswahl-/Prefs-/Historyzustand beim Lesen. Keine eingebettete ICC-/Monitorprüfung und keine native Desktop-/Pixel-/HDR-Abnahme.


## Sammel-Schriftzuordnung · N02

`n02-multi-font-light.png` (1000x900) und `n02-multi-font-dark.png` (390x900) zeigen den echten Inspector-/Dialogpfad unter `tests/browser/font-batch.html`. Zwei explizit gemerkte Textebenen verschiedener Kompositionen, echte UI-Primitives, ausdrücklich synthetische IPC. Bold/Regular werden bewusst JetBrains Mono Regular zugeordnet, Italic beibehalten. Gezeigt ist der geprüfte Gesamtplan vor Zustimmung. Anschließend separate Zustimmung und Tab/Enter angewendet; zwei Ziele, Literaltext/Zeilenumbruch und je2 Keycontrols erhalten. Projektwechsel leert die Merkliste. Abstände, Umbruch, Fokus und fehlende Überlagerung/horizontale Überbreite geprüft; eigener T3-Tab und Vite1433 beendet. Native Datentests prüfen separat geladenes reales Fontinventar, atomare Commandausführung, Fehler/Abbruch/Stale/No-op, Undo/Redo und Serialisierung. Keine native Desktop-/IPC-GUI-/Glyphen-/Renderpixelabnahme.


## Explizite Textsuche/-ersetzung · N20

`n20-text-replace-results.png` (1100×820) zeigt die Trefferansicht: vier explizit gewählte Compziele mit langem und doppeltem Namen samt `#ID`, gruppierte Ebenen, Kontextausschnitte mit Absatztrenner, Zeichenstil und einen gesperrten Stilgrenztreffer mit Grund. `n20-text-replace-light.png` (1100×820) zeigt den geprüften Plan `Sale → Sommer-Deal 🌿` mit Vorher/Nachher nebeneinander, Bereichen samt Stil und separater Zustimmung in der Fußleiste. `n20-text-replace-dark.png` (390×844) zeigt den bewussten Löschmodus schmal und dunkel mit Einfügestrich. Synthetische IPC unter `tests/browser/text-replace.html`, Tastaturweg Space/Tab/Enter/End/Home, Projektwechsel und Escape ohne Mutation geprüft. Keine native GUI-/IPC-/Font-/Renderpixelabnahme. Eigener Inkognito-Tab und Vite1436 beendet.


## Loopperiode und Zeitversatz · N18

`n18-key-loop-light.png` (1000×900) und `n18-key-loop-dark.png` (390×900) zeigen den echten Inspector-/Keyframe-/Dialogweg unter `tests/browser/key-loop.html` mit ausdrücklich synthetischer IPC. Keys bei2/4 Kompositionssekunden wurden per Tab/Shift+Enter bewusst gewählt, Periode4s und Zeitversatz−0,25s geprüft. Separate Zustimmung und Tastatur übernahmen eine Expression; vier Keys blieben erhalten. Erneutes Prüfen ergab No-op ohne Apply, Projektwechsel leerte Auswahl/Expression/Plan, neue Vorschau per Escape ohne Mutation verworfen. Abstände, Umbruch, Tabelle, Fokus und fehlende Überlagerung/horizontale Überbreite geprüft. Native Tests werten separat die echte Expressionruntime einschließlich 2D-/3D-Dimensionen, negativen Zeiten, Minimumperiode, Undo/Redo und Serialisierung aus. Kein nativer GUI-/IPC-/Renderpixelproof; nur eigener T3-Tab/Vite1435 benutzt und beendet.

## N20 · Sol-Integration

`n20-integration-error-light.png` zeigt den aktuellen fokussierten synthetischen Suchfehler (1000×900), `n20-integration-plan-dark.png` den schmalen Plan (390×900). `n20-integration-stress-light.png` zeigt200 unterstützte Treffer auf128 Textebenen nach Home, ohne horizontale Überbreite. `n20-integration-native-plan.png` und `n20-integration-native-redo.png` stammen aus dem **echten isolierten Tauri-WebView** mit eigener Appkennung und synthetischer nativer Session; keine Browsermocknachweise. Zwei Compziele, je erster von zwei Treffern, ErsatzSommer, gemeinsames Undo/Redo und stabile Escape-Schließung tatsächlich bedient. Inter-Regular-Metadaten, sichtbare UI-/Emoji-/Thumbnaildarstellung dieses Falls geprüft; keine allgemeine Font-/Renderpixelmatrix. Methoden und Messgrenzen in `docs/text-replacement-integration.md`. Frühere Opusscreenshots bleiben erhalten.
