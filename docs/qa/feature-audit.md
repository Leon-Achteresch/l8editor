# Solo-Audit: vollständiges Feature- und Edge-Case-Inventar

Stand: 3. November 2026. Ab diesem Auftrag keine Delegation. Vorhandene Änderungen und frühere Ergebnisse sind Ausgangsmaterial, kein Nachweis für die neue Prüfung.

## Prüfmaßstab

Für jede Zeile: normaler Ablauf, leere/ungültige Eingabe, Grenzwert, Abbruch, Wiederholung, Fehlerbehandlung, Undo/Redo soweit sinnvoll, Tastatur und Anfänger-Verständlichkeit. Status **offen** bedeutet ausdrücklich nicht geprüft. **Code** ist ein Codebefund; **Test** ein ausgeführter automatisierter Fall; **Nativ** ein ausgeführter Desktop-Ablauf; **Visuell** eine betrachtete aktuelle Aufnahme. Ein grüner Unit-Test bestätigt keine manuell ungetestete Oberfläche.

Funktionen bekommen einen eindeutigen Ort. Zusätzliche Tiefe über benannte Menüs/Popups. Shortcuts sind alternative Eingabewege, keine zweite sichtbare Oberfläche. Unterschiedliche Darstellungen derselben Daten werden auf wirklichen Nutzen geprüft.

## Ablauf

- [x] Featurebereiche und einzelne Prüfpunkte aufschreiben.
- [x] Vollständige Testsuite und Typecheck als Ausgangsbasis ausführen.
- [ ] Je Bereich Code, vorhandene Tests und native Bedienung prüfen.
- [x] Bugs mit reproduzierbarem Fall und Schweregrad erfassen.
- [x] Unklare Bedienung und Doppelungen erfassen.
- [x] Bisher reproduzierte lokale Befunde korrigieren und Regressionen ergänzen.
- [ ] Gesamtsuite, Build, native Abläufe und Screenshots abschließend prüfen.

## Einzelprüfpunkte

### Start und Projektübersicht

Quellbereiche: `welcome,overview`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F001 | Erststart | Teilprüfung: Test + Nativ + Visuell | Runde 42: lokales leeres Projekt ohne Verlauf, Startaktionen ohne Editing-Panels; echter Installations-/Login-Erststart separat |
| F002 | Neues Projekt | Test + Nativ | Runde 19: Hauptkomposition erzeugen, genau eine Komposition; Dirty-Abbruch/Save/Verwerfen zusätzlich Test |
| F003 | Demo | Test + Nativ + Visuell | Runde 42: Demo über Befehlssuche, Ebenen/aktive Komposition und natives PNG geprüft; Welcome-Button im UI-Test |
| F004 | Projektübersicht öffnen/schließen | Test + Nativ | Runde 19: drei Wiederholungen, Suchfokus, Escape/Fokusrückgabe, gleicher Editor |
| F005 | Letzte Projekte öffnen | Test + Nativ | Runde 56: anderes gültiges eigenes Projekt aus der Übersicht öffnen; Inhalt/Pfad bestätigt. Aktuelles fortsetzen und fehlender Pfad zuvor nativ |
| F006 | Fehlende zuletzt verwendete Datei | Test + Nativ | Fehlermeldung, bestehende Komposition/Projektpfad erhalten, Controls wieder frei |
| F007 | Kompositionskarten | Test + Nativ | Karten und Metadaten, Filter/Keine Treffer, öffnen; Audio nicht als Komposition |
| F008 | Leeres Projekt | Test | Fortsetzen führt zur ersten Kompositionserstellung; fehlende Engine sperrt Aktionen |
| F009 | Ungespeicherte Änderungen beim Wechsel | Test + Nativ | Save/Fehler/Verwerfen/Abbrechen im Hook; echter XML-Drop-Wechsel mit Abbruch/Verwerfen Runde 15 |

### Dateien und Medien

Quellbereiche: `project,desktop/lib/file-dialogs`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F010 | Projekt öffnen | Test + Nativ | Runde 47: eigenes JSON-Projekt im tatsächlichen Picker ausgewählt und geöffnet; zuvor XML-Kopie nativ und JSON/XML-Roundtrip in Engine |
| F011 | Speichern | Test + Nativ | Runde 32: bestehende eigene Datei speichern, Dirty zurücksetzen; Such-/Viewerzustand und DOM erhalten. Fehler separat Runde 20 |
| F012 | Speichern unter | Test + Nativ | Runde 32: tatsächliche neue Datei und neuer Pfad, lokale Controls erhalten; erneuten OS-Picker im Test, XML-Kopiedialog zuvor nativ |
| F013 | Import Einzeldatei | Test + Nativ | Runde 47: PNG mit Unicode-Dateinamen im tatsächlichen macOS-Importdialog ausgewählt; Projekt-/Timelineeintrag bestätigt |
| F014 | Mehrfachimport | Test + Nativ | Runde 47: zwei PNGs im Picker per Cmd gemeinsam ausgewählt, zwei neue Items/Ebenen; ein Undo entfernt beide atomar |
| F015 | Dialog abbrechen | Test + Nativ | Runde 47: Überschreibhinweis, Save-As-Dialog und Importpicker abbrechen; Werte/Pfade/Itemzahl bleiben erhalten |
| F016 | Ungültiger Pfad | Test + Nativ | Runde 20: fehlendes Projekt/Medium und ungültiger Speicherordner, Zustand erhalten |
| F017 | Unicode und Leerzeichen | Test + Nativ | Runde 47: Umlaut, griechische Buchstaben und Leerzeichen im echten Medienpicker; XML-Projektpfad und Rust-Unicode-Export zuvor geprüft |
| F018 | Nicht lesbare Datei | Test + Nativ | Runde 20: chmod 000, kaputtes JSON und binäre Projektdatei mit sichtbarer Fehlermeldung |
| F019 | Nicht unterstütztes Medium | Test + Nativ | Runde 20: XYZ, kaputtes PNG, fehlendes PNG; Teilimport erhält valide Datei und ist atomar undoable |
| F020 | Drag-and-drop | Teilprüfung: Test + Nativ | Runde 15: physischer XML-/PNG-Drop, Dirty-Abbruch/Verwerfen; gemischte/ungültige Pfade im Test |
| F021 | Dateikonflikt | Teilprüfung: Test + Nativ | Runde 47: bestehendes eigenes Save-As-Ziel mit OS-Replace/Cancel, Original-/Zielwerte unabhängig gelesen. Kein Schutz vor externem parallelem Writer behauptet |

### Projektpanel

Quellbereiche: `project`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F022 | Ordner auf/zu | Test + Nativ | Runde 32: geschlossen/auf/zu; Suchreset stellt geschlossenen Zustand wieder her |
| F023 | Verschachtelte Ordner | Test + Nativ | Runde 32: zwei echte Ordnerebenen, Kindkomposition erst nach Öffnen beider sichtbar; 20.000 Ebenen im reinen Daten-Test |
| F024 | Suche | Test + Nativ | Runde 32: Groß-/Kleinschreibung, Whitespace, Unicode und geschlossene Nachfahren; Projektwechsel setzt alte Suche zurück |
| F025 | Suche ohne Treffer | Test + Nativ | Keine Treffer sichtbar, Löschen stellt Ordnerzustand wieder her |
| F026 | Komposition per Doppelklick | Test + Nativ | Runde 32: Rückkehr zur Hauptkomposition per Doppelklick ohne remountende Suchoberfläche |
| F027 | Komposition per Enter | Test + Nativ | Runde 32: gefundene verschachtelte Unicode-Komposition öffnen, Engine-ID bestätigt |
| F028 | Vorschau/Thumbnail | Test + Nativ + Visuell | Runde 59: Inhaltsänderung aktualisiert tatsächliche Miniaturpixel; deduplizierte Abfragen und Projektisolation im Test. Fehlerfallback/Erholung erneut nativ |
| F029 | Fehlerhaftes Thumbnail | Test + Nativ | API-Fehler und nicht dekodierbare Bilddaten; verständlicher Ersatz und Erholung |
| F030 | Auswahl bei laufendem Befehl | Test | Lokale Suche/Auswahl erlaubt; mutationsabhängige Aktionen gesperrt |
| F031 | Projekt ohne aktive Komposition | Nativ | Letzte Komposition schließen; Projektpanel bleibt erhalten |

### Komposition

Quellbereiche: `composition`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F032 | Anlegen | Test + Nativ | Runde 37: alle sechs Formate mit Unicode-Namen, genau eine neue Komposition und atomarer Undo; doppelte Submits abgesichert |
| F033 | Formatpresets | Test + Nativ | Runde 18: alle sechs Dropdown-Presets, Maße und atomic Undo |
| F034 | Breite/Höhe | Teilprüfung: Test + Nativ | 3 px abgelehnt; bisherige Engine-Breite bleibt erhalten |
| F035 | Framerate inkl. NTSC | Teilprüfung: Test + Nativ | 24000/1001, 30000/1001, 60; reine Namensänderung erhält exakte Rate; ungültige Werte abgewiesen |
| F036 | Dauer | Test + Nativ | Runde 18: ungültige Dauer; Runde 37: genau ein Frame bei 10 fps, Ebene/Vorschau und Navigation bei Frame 0 |
| F037 | Name | Teilprüfung: Test + Nativ | Runde 2: Unicode-Name speichern und Undo; Feld bleibt gemountet |
| F038 | Ungültige/leere Zahlen | Test + Nativ | Runde 18: zwölf ungültige Eingaben ohne Engine-Mutation |
| F039 | Dauer unter einem Frame | Test + Nativ | Runde 18: 0,001 s bei 30 fps abgewiesen, Snapshot unverändert |
| F040 | Übernehmen | Teilprüfung: Test + Nativ | Runde 2: mehrfacher Submit gesperrt; fremde verspätete Antwort ignoriert |
| F041 | Abbrechen | Test + Nativ | Runde 37: Button/Escape ohne Mutation, Fokus zurück, neuer Dialog ohne verworfenen Entwurf; während Erstellung gesperrt |
| F042 | Wechsel A/B/A | Test + Nativ | Runde 36: späte Fehler und gleiche Einstellungen mit anderer ID; Runde 37: echter A/B/A-Wechsel verwirft nicht übernommenen Entwurf |
| F043 | Letzte Komposition schließen | Nativ | ux-qa: Projektpanel bleibt gemountet |

### Arbeitsbereich und Navigation

Quellbereiche: `shell,layout`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F044 | Panelnavigation | Test + Nativ | Runde 39: alle vier Rail-Aktionen fokussieren das sichtbare Panel; Viewer bleibt erhalten |
| F045 | Panelgrößen | Test + Nativ + Visuell | Runde 39: drei Separatoren per Tastatur und tatsächlichem Pointer-Drag; Größen unabhängig nachgelesen |
| F046 | Gespeichertes Layout | Test + Nativ | Runde 39: Größen speichern; erneutes Mounten stellt Proportionen im Test wieder her |
| F047 | Kaputte gespeicherte Daten | Test + Nativ | Runde 39: ungültiges JSON, negative/zu große Werte, 0-Summe und Typfehler; nutzbarer Fallback. Quotenfehler im Test |
| F048 | Kleine Fenster | Test + Nativ + Visuell | Runde 39: 1100, 900 und 640 px ohne Remount; QA-Override unter Produktionsminimum 1000 px |
| F049 | Fenster maximieren | Test + Nativ | Runde 41: tatsächliches macOS-Maximieren und Wiederherstellen, identischer Viewer |
| F050 | Einstellungen und zurück | Test + Nativ | Runde 11: drei Routenwechsel ohne Remount; Suche/Zoom bleiben; versteckte Shortcuts isoliert |
| F051 | Unbekannte Route | Test + Nativ + Visuell | Runde 41: unbekannter Hashpfad, klare deutsche Rückkehraktion; Editor/Projekt ohne Remount erhalten |
| F052 | Header-Überlauf | Nativ + Visuell | Runde 39: sichtbare Header-Aktionen innerhalb Fenster; 640-px-macOS-Inset korrigiert |

### Befehle und Tastatur

Quellbereiche: `shortcuts,command`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F053 | Befehlssuche | Test + Nativ | Runde 41: Text-/Kategorie-Suche, Keyboardcursor, leere Queries, deaktivierte Aktion; Wiederöffnung und aktuelle Commands im Test |
| F054 | Suche ohne Treffer | Test + Nativ | Runde 41: Unicode ohne Treffer, Enter ohne Aktion, Whitespace stellt Liste wieder her |
| F055 | Deaktivierter Befehl | Teilprüfung: Test | Runde 2: Palette respektiert Busy und deaktiviertes comp.new |
| F056 | Unbekannter Befehl | Test + Nativ | Runde 45: tatsächlich unbekannter Engine-Befehl abgelehnt, gesamter Snapshot unverändert |
| F057 | Tab-Fokus | Teilprüfung: Test + Nativ | Runde 41: Tab/Shift-Tab in Befehlssuche; native Panel-Separatoren in Runde 39. Nicht jede Tabfolge aller Dialoge einzeln geprüft |
| F058 | Escape | Test + Nativ | Escape in Suche, Erstellung, Übersicht, Viewer und Popups; Fokusrückgabe und Pending-Sperren separat abgesichert |
| F059 | Fokus in Eingabefeld | Test + Nativ | Runden 33/36/41: Texteingaben isoliert; bewusst erlaubtes Cmd/Strg+S speichert gültige Entwürfe |
| F060 | Fokus in Popup | Test + Nativ | Runde 41: Erstellung blockiert globale Suche; Editoraktionen in Menüs/Listboxen isoliert |
| F061 | Panelscope | Test | Runde 2: Fokus im/außerhalb Panel; Standard-Fallback bleibt verfügbar |
| F062 | Doppelte Tastenkürzel | Test | Runde 2: Panel/globaler Fallback und explizites V ohne Doppelaktion |
| F063 | Schnelle Tastaturwiederholung | Test + Nativ | Runde 41: Suchshortcut bei repeat/IME ohne Toggle; zwölf Cursor-Schritte bleiben bei vorhandener Option. Befehlsqueue separat getestet |
| F064 | Cmd/Strg+F | Test + Nativ + Visuell | Runde 45: Cmd/Strg+F aus Eingaben, Modal-Isolation, Tab-Position erhalten; echtes Cmd+F nativ bestätigt |

### Ebenen erstellen und auswählen

Quellbereiche: `LayerCreationMenu,timeline`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F065 | Text | Nativ | Text über zentrales Menü erstellen und Undo |
| F066 | Form | Nativ | Form über zentrales Menü erstellen, Undo/Redo |
| F067 | Farbfläche | Nativ | Farbfläche über Menü erstellen und Undo |
| F068 | Null | Nativ | Null über Menü erstellen und Undo |
| F069 | Kamera | Nativ | Kamera über Menü erstellen und Undo |
| F070 | Licht | Nativ | Licht über Menü erstellen und Undo |
| F071 | Einzelauswahl | Test + Nativ | Runde 34: einzelne Timeline-Auswahl; Engine-IDs bestätigt |
| F072 | Mehrfachauswahl | Test + Nativ | Runde 34: Cmd/Ctrl hinzufügen/entfernen; tatsächlicher Canvas-Auswahlrahmen über zwei Texte |
| F073 | Bereichsauswahl | Test + Nativ | Shift-Bereich anhand realer Ebenenreihenfolge bestätigt |
| F074 | Gesperrte Ebene | Test + Nativ | Runde 38: gesperrte Ebene und Eigenschaftsfelder; Layerwechsel verwirft unzulässigen Kontext |
| F075 | Auswahl aufheben | Test + Nativ | Ctrl auf einzige Auswahl führt zu leerer Engine-Auswahl |

### Ebenenschalter und Beziehungen

Quellbereiche: `TimelineSwitches,TimelineLayerRow`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F076 | Sichtbarkeit | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F077 | Audio | Test + Nativ | Importiertes WAV: Audiowert toggeln und Undo, Textaudio deaktiviert. Kein Nachweis hörbarer Audioausgabe aus der stillen Fixture |
| F078 | Solo | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F079 | Sperre | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F080 | Shy | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F081 | Qualität | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F082 | Effekte | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F083 | Frame Blend | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F084 | Motion Blur | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F085 | Adjustment | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F086 | 3D | Test + Nativ | Runde 34: tatsächlichen Schalterwert ändern und genau ein Undo; gesperrte Bearbeitung und ausgewählte Gruppen zusätzlich in UI-Tests |
| F087 | Parent | Test + Nativ | Parent über Dropdown setzen/entfernen und beide einzeln rückgängig |
| F088 | Ungültige Parent-Beziehung | Test + Nativ | Nachfahren fehlen im Dropdown; kaputte/zyklische und 20.000 tiefe Ketten im Helper-Test abgewiesen |
| F089 | Blend-Modus | Test + Nativ | Alle acht sichtbaren Blend-Modi über Dropdown, Enginewert und je Undo |
| F090 | Alt-Isolation | Test + Nativ | Alt-Solo isoliert Title, unselektierte Ebenen bleiben unverändert; Mehrfachsichtbarkeit separat bestätigt |

### Timeline und Zeit

Quellbereiche: `timeline`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F091 | Ebenenansicht | Test + Nativ | Ebenenansicht mit vier echten Ebenen, Filtern, Beziehungen und Schaltern |
| F092 | Spuransicht | Test + Nativ | Ebenen/Spuren mehrfach wechseln; Inhalte und lokalen Zoom erhalten |
| F093 | Ebenensuche | Test + Nativ | Unicode, Whitespace und Groß-/Kleinschreibung; Inhalt unverändert |
| F094 | Keine Treffer | Test + Nativ | Keine passenden Ebenen; separater korrekter Shy-Leerzustand und Rückkehr |
| F095 | Zoomgrenzen | Test + Nativ | Timeline-Zoom 1 bis 8, Buttons an Grenzen deaktiviert |
| F096 | Zoom nach Reiterwechsel | Nativ | ux-qa: Zoom bleibt 2 |
| F097 | Timecode | Test + Nativ | 1,5 s bei 30 fps → 00:00:01:15; NTSC/Subframe zusätzlich reine Zeitcode-Tests |
| F098 | Frame vor/zurück | Test + Nativ | Vorher/Nachher an beiden Kompositionsgrenzen bleibt auf gültigem Frame |
| F099 | Anfang/Ende | Test + Nativ | Erster Frame 0, letzter Frame 5−1/30 s |
| F100 | Scrub schnell | Test | Burst-Coalescing, neuestes Ziel, begrenzter Cache und framegenaue Quantisierung im Scrub-Hook |
| F101 | Scrub abbrechen | Test | Escape/Pointercancel ohne Commit, verspätetes Release ignoriert, Unmount räumt auf |
| F102 | Drag außerhalb | Test + Nativ | Runde 35: Capture über rechte Timelinegrenze bis Inspector; gültige Ein-Frame-Grenze erhalten |
| F103 | Arbeitsbereich Anfang/Ende | Test + Nativ | Anfang 1,5 s; Ende am Frame 3 s setzt exklusiven Rand auf 3+1/30 s; beide Undo |
| F104 | Sehr kurze Komposition | Test + Nativ | Runde 37: Ein-Frame-Komposition, Next/End/Scrubber bleiben bei 0; echte Wiedergabepixel und Stop bei 0 |

### Trimmen und Schneiden

Quellbereiche: `use-layer-bar,use-timeline-cut`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F105 | Verschieben | Test + Nativ | Echter Clip-Pointerdrag: [0;4,133333] → [0,433333;4,566667] s, Undo; fremde Pointer und Pen-Up zusätzlich Test |
| F106 | Trim In | Test + Nativ | Keyboard und tatsächlicher In-Griff; Kompositionsrand und Ein-Frame-Mindestlänge bestätigt |
| F107 | Trim Out | Test + Nativ | Tatsächlicher Out-Griff von 5 auf 4,133333 s, ein Undo; Ein-Frame-Startclip rechts auf 0,9 s erweitern |
| F108 | Ein-Frame-Grenze | Test + Nativ | Genau ein Frame nach Ziehen über Endgrenze; getrennte Griffe an beiden Rändern hit-testbar und wieder erweiterbar |
| F109 | Gesperrter Clip | Test | Gesperrten Clip weder speichern noch auf andere Spur verschieben |
| F110 | Tastaturverschieben | Test + Nativ | Pfeil rechts ein Frame, Shift zehn Frames, Undo und Redo der tatsächlichen Clipzeiten |
| F111 | Schnittmodus | Test + Nativ | Runde 8/10: C aktivieren, V/Escape beenden, nach Schnitt aktiv bleiben |
| F112 | Schnitt am Rand | Test + Nativ | Schnitt direkt auf 0/5 s ohne Mutation; ungültige Geometrie abgelehnt |
| F113 | Wiederholte Schnitte | Test + Nativ | Runde 10: zwei Schnitte an 2/3 s, Zeit und Spurzuordnung erhalten |
| F114 | Fehlgeschlagener Schnitt | Teilprüfung: Test | Engine false/reject mit Rückmeldung und A/B/A-Kontextisolation |
| F115 | Pending-Drag | Test | Clip bleibt während noch offenem Engineversprechen an seiner Vorschauposition |
| F116 | Undo/Redo nach Schnitt | Test + Nativ | Runde 56: zwei Schnitte einzeln undo/redo, alle Grenzen und Arbeitszeit erhalten |

### Viewer

Quellbereiche: `viewer`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F117 | Einpassen | Test + Nativ | Hand-Pan um 40×25 Bildschirmpixel, Einpassen stellt ursprüngliche Stagegrenzen wieder her |
| F118 | Zoom min/max | Test | Zoom begrenzt auf 0,02 bis 8; Größenänderung, Verkleinern/Vergrößern und Fit im Canvas-Test |
| F119 | Pan | Test + Nativ | Tatsächliche Hand-Mausgeste; keine Projekttransformation verändert |
| F120 | Raster | Test + Nativ | Raster toggeln, bei Save erhalten und Projektwechsel zurücksetzen |
| F121 | Snapping | Test | Kanten/Mitten und Bildschirmtoleranz in reiner Geometrie; Alt setzt Snapping aus. Native Gesten mit bewusst deaktiviertem Snapping |
| F122 | Auswahlrahmen | Test + Nativ | Canvas-Marquee wählt Title und Second Ü, Third bleibt unselektiert |
| F123 | Verschieben | Test + Nativ | Echte Mausgeste: [160,180] → [190,1914867;200,4522974]; ein Undo stellt exakt den Ausgangswert her |
| F124 | Skalieren | Test + Nativ | Echte Griffgeste → [148,9344546;126,9860010;100] Prozent; ein Undo zurück auf [100,100,100]; Shift separat Test |
| F125 | Drehen | Test + Nativ | Echter Drehgriff → 46,036393°; ein Undo zurück auf 0° |
| F126 | Shift-Einschränkung | Test | Shift begrenzt Bewegung, gibt beim Skalieren das Seitenverhältnis frei und zeichnet Quadrat in Geometrie-/Canvas-Tests |
| F127 | Alt | Test | Alt-Auswahl durch Ebenen und deaktiviertes Snapping; kein pauschaler nativer Nachweis aller Modifikatoren |
| F128 | Escape | Test + Nativ | Canvas-Textentwurf per Escape unverändert verwerfen; laufende Drag-Geste im Canvas-Test |
| F129 | Text erstellen/bearbeiten | Test + Nativ | Mehrzeiliges Unicode im Canvas-Editor per echtem Cmd+Enter speichern, Engine-/Pixelvergleich und Undo; leere Eingabe gesperrt, Escape verwirft |
| F130 | Form erstellen | Test + Nativ | Rechteck und Ellipse per tatsächlicher Mausgeste erzeugt, korrekte Bounds/Füllung und je Undo |
| F131 | Kein Frame | Test | Kein Frame und rohe/PNG-Bilder im CompositionViewer/Frame-Test; keine simulierte erfolgreiche Browservorschau |
| F132 | Renderfehler | Teilprüfung: Test + Nativ + Visuell | Runde 61: tatsächlicher PNG-Decoderfehler und Erholung bei neuem gültigem Bild; rohe Pixel, späte Antworten und Retry automatisiert. GPU-/Engineausfälle separat |
| F133 | Kompositionswechsel | Test + Nativ | Neues Projekt trotz gleicher Kompositions-ID verwirft alten Canvaszustand; normale Wechsel im Hook/Canvas-Test |

### Tracking

Quellbereiche: `tracking`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F134 | Quellvideo wählen | Test + Nativ | Runden 25–28: eigenes MP4 importieren, echte Videoquelle am Canvas wählen und analysieren |
| F135 | Zielebene wählen | Test + Nativ | Genau eine Textebene wählen; Target-ID nach Analyse erhalten; Mehrfachauswahl/Locks im Hook |
| F136 | Punkt wählen | Teilprüfung: Test + Nativ | Punkt wählen, Größe 7 ablehnen, 32 zulassen, abbrechen |
| F137 | Track-Bereich | Teilprüfung: Test + Nativ | Kurze Quelle bis Clip-/Kompositionsgrenze, 60 Keys; Arbeitszeit nach Analyse unverändert |
| F138 | Ungültige Quelle | Test + Nativ | Runde 45: ohne nutzbare Videoquelle Tracking-Aktion deaktiviert und nicht ausführbar; defekte importierte Mediendateien separat Runde 20 |
| F139 | Gesperrtes Ziel | Test | Gesperrtes Ziel macht vorher gewählten Tracking-Punkt ungültig |
| F140 | Abbruch | Test + Nativ + Visuell | Runde 52: laufende Analyse per Button und Escape außerhalb des Formulars atomar zurücknehmen; Retry und Erfolg/Undo/Redo |
| F141 | Fehler | Teilprüfung: Test | Promise-Ablehnung sichtbar, erneuter Versuch möglich |
| F142 | Undo | Test + Nativ | Dreimal Videoanalyse mit genau einem Undo zum vollständigen ursprünglichen Property-Baum und Redo |

### Eigenschaften

Quellbereiche: `property`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F143 | Skalar | Teilprüfung: Test + Nativ | Deckkraft editieren; Speicherung und Seek ohne Feld-Remount |
| F144 | Vektor X/Y/Z | Test + Nativ + Visuell | Runde 60: gemeinsame XYZ-Änderung, unvollständiges X/Y, Escape, Fokus/DOM, atomarer Undo/Redo und kein doppelter Historyeintrag |
| F145 | Farbe RGBA | Test + Nativ | Runde 38: Alpha ändern, RGB erhalten, Undo, leeres Alpha ohne Mutation und Escape; RGBA-Draft im UI-Test |
| F146 | Boolean | Test + Nativ | Runde 38: nativer Lichtschatten An/Aus unmittelbar übernehmen und Undo; kein doppelter Blur-Write |
| F147 | Enum | Test + Nativ | Runde 38: natives Falloff-Dropdown, sofortige Übernahme und Undo; numerischer Fallback weist negative Werte ab |
| F148 | Komplexer Wert | Teilprüfung: Test + Nativ | Runde 9: Textdokument, Unicode, Schriftgröße, Metadaten/Undo; Runde 49: strukturierter Verlauf mit Farbe/Position/Alpha/Deckkraft, nativ Save/Undo/Redo. Runde 50: Pfadvorschau, Punkt-/Tangentenfelder, negative Koordinaten und Feather-Erhalt mit nativem Undo/Redo. Weitere Pfad-Topologien separat |
| F149 | Unvollständige Zahl | Test + Nativ | Runde 36/38: leerer Skalar/Alpha wird nativ nicht als 0 geschrieben, Vektor zusätzlich im Test; Fehlerkorrektur/Save und Escape |
| F150 | Enter | Test | Enter übernimmt Property-Wert |
| F151 | Blur | Test | Verlassen des Property-Formulars übernimmt Draft genau einmal |
| F152 | Escape | Test | Escape verwirft skalaren und unvollständigen Vektor-Draft |
| F153 | Fehlgeschlagene Übernahme | Test | False-Rückgabe und Verbindungsfehler unterscheiden sich von ungültiger Eingabe; Retry bleibt möglich |
| F154 | Fokus nach Update | Test + Nativ | Runde 60: Vektor-Z hält Fokus und DOM nach tatsächlichem Engine-Commit. Scalar nativ bei Edit/Seek; weitere Kontextfälle automatisiert |
| F155 | Undo | Test + Nativ | Runde 38: Farbe, Bool, Enum und bestehender animierter Wert; aktualisierten Key zusätzlich Redo |
| F156 | Seek | Nativ | Deckkraftfeld bleibt bei Frame-Navigation bestehen |
| F157 | Gesperrte Ebene | Test + Nativ | Runde 38: Werte lesbar, Input readOnly und Apply/Key disabled; Submit ohne Mutation, Unlock stellt Bearbeitung wieder her |
| F158 | Property-Filter | Test + Nativ | Runde 38: A/P/S/R/T/U/E mit aktueller Engine-Belegung und sichtbarem Reset; U nativ vorher wirkungslos, korrigiert |

### Keyframes

Quellbereiche: `keyframe,TimelineProperty`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F159 | Key setzen | Teilprüfung: Nativ | Deckkraft-Key setzen und über animierte Wertänderung ergänzen |
| F160 | Key aktualisieren | Test + Nativ | Runde 38: Wert am vorhandenen Key ändern, Anzahl bleibt drei; Undo/Redo |
| F161 | Zum Key springen | Test + Nativ | Runde 38: Klick navigiert und selektiert tatsächlichen Engine-Key; positives und negatives Stretch |
| F162 | Key löschen | Teilprüfung: Nativ | Deckkraft-Key löschen und Undo |
| F163 | Mehrfachauswahl | Test + Nativ | Runde 38: Shift/Cmd/Strg toggeln Keys; tatsächliche Auswahl sichtbar und bei Ease/Löschen bestätigt |
| F164 | Easy Ease | Teilprüfung: Nativ | Easy Ease über Keyframe-Popup |
| F165 | Ease In/Out | Test + Nativ | Runde 38: In/Out und beide Seiten über Befehlssuche; nur gewählte Keys ändern sich, jeweils ein Undo |
| F166 | Gestretchte Ebene | Test + Nativ | Runde 38: 200 % Stretch, Navigation/Layerzeit-Selektion/Key löschen und Undo |
| F167 | Negatives Stretch | Test + Nativ | Runde 38: −200 % Stretch, Navigation/Layerzeit-Selektion/Key löschen und Undo |
| F168 | Key außerhalb Komposition | Test + Nativ | Runde 38: Sprungbuttons für Keys vor 0/nach Ende disabled; Timeline zeigt nur Keys innerhalb der Komposition |
| F169 | Animierte Eigenschaften anzeigen | Test + Nativ | Runde 38: echte U-Belegung und umbelegtes F6 im Test; natives U zeigt Animiert und Reset |

### Effekte und Bibliothek

Quellbereiche: `effects`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F170 | Suche | Teilprüfung: Test + Nativ | Gaussian Blur nativ suchen; keine Treffer im UI-Test |
| F171 | Kategorien | Test + Nativ | Runde 22: Kategorieauswahl, ausschließlich passende Ergebnisse, Filterreset ohne Mutation |
| F172 | Favoriten | Test + Nativ | Setzen/Filtern/Entfernen nativ; Remount-Persistenz und defekte Daten im UI-Test |
| F173 | Zuletzt verwendet | Test | Erfolgreiche Anwendungen in Reihenfolge, Fehler nicht speichern, Grenze zwölf; natives Anwenden 68 Vorlagen |
| F174 | Effekt anwenden | Test + Nativ | Runde 23: alle 308 Effekte mit Standardparametern, Render-Dekodierung und atomarem Undo; Gaussian-Parameter zusätzlich nativ |
| F175 | Preset anwenden | Test + Nativ | Runde 22: alle 68 Bibliotheksvorlagen, Property-Änderung, PNG-Dekodierung, atomarer Undo |
| F176 | Effekt entfernen | Test + Nativ | Einzelne Effektinstanz entfernen und per Undo wiederherstellen |
| F177 | Keine Auswahl | Test | Bibliothek ohne Ziel erkunden, Anwendung gesperrt |
| F178 | Nicht unterstützter Effekt | Teilprüfung: Test + Nativ | Runde 45: unbekannte Effekt-ID abgewiesen, Eigenschaften/Auswahl/Snapshot unverändert; Projekt mit externem fehlenden Plugin separat |
| F179 | Bibliotheksfehler | Test | Katalogfehler mit erneutem Laden |
| F180 | Doppelklick | Test | Doppelklick übernimmt und speichert nur erfolgreiche Anwendungen im Verlauf |
| F181 | Details | Test + Visuell | Effektauswahl, Details und angehefteter Anwenden-Bereich |

### Animationsvorlagen

Quellbereiche: `animation`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F182 | Einblenden | Test + Nativ | Runde 7: Einblendwerte und tatsächliche PNG-Sichtbarkeit für vier Presets × drei Dauern |
| F183 | Ausblenden | Test + Nativ | Runde 7: Ausblendwerte und tatsächliche PNG-Sichtbarkeit für vier Presets × drei Dauern |
| F184 | Vier Presets | Test + Nativ | Runde 7: Alle vier Schnellanimationen, genaue Transformationswerte |
| F185 | Dauer | Test + Nativ | Runde 7: Je 0,3 / 0,6 / 1 s; schnelle Optionsänderung per Regression |
| F186 | Abspielkopf nahe Ende | Test + Nativ | Runde 7: Letzter Frame ohne Mutation abgelehnt; erster Frame danach erfolgreich |
| F187 | Bestehende Animation | Test + Nativ | Runde 45: vorhandener Key bleibt beim Presetversuch erhalten; nach Undo gelingt Anwenden und atomarer Undo |
| F188 | Gesperrte Ebene | Test + Nativ | Runde 22: Vorlagenaktion deaktiviert und kein Property-Write; Schnellanimation nutzt dieselbe Busy-Sperre |
| F189 | Fehler | Test + Nativ | Runde 7: End-Frame-Fehler und anschließender erfolgreicher Retry |
| F190 | Undo | Test + Nativ | Runde 7: Alle 24 Schnellanimationen mit einem Undo zurückgenommen |
| F191 | Reduzierte Bewegung | Teilprüfung: Test | Vorhandene Reduced-Motion-Regression zeigt Panel sofort ohne räumlichen Eingang; nicht jede Animation unter nativer Betriebssystempräferenz geprüft |

### Wiedergabe

Quellbereiche: `playback,use-playback`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F192 | Play | Test + Nativ | Runde 33: Start per Button, sichtbare native Canvaspixel und Fortschritt |
| F193 | Pause | Test + Nativ | Stopp per Button, letzter Frame synchronisiert, UI wieder frei |
| F194 | Space | Test + Nativ | Space und Shift-Space starten; Input/Popup isolieren den Shortcut |
| F195 | Numpad-Varianten | Test + Nativ | Num0, Shift-Num0 und Alt-Num0 jeweils starten und stoppen |
| F196 | Escape | Test + Nativ | Escape beendet jede der fünf Shortcutvarianten; Popup-Escape bleibt lokal |
| F197 | Wiederholen | Test + Nativ | Tatsächliches Zurückspringen nach dem letzten Frame; ohne Schleife Stopp bei Frame 5 |
| F198 | Vorschaubereich | Test + Nativ | Alle vier Bereiche: gespeicherte Auswahl, tatsächlicher erster/letzter Frame und Stoppzeit; eigener Arbeitsbereich 0,1–0,4 s |
| F199 | Abspielen ab | Test + Nativ | Beide Startoptionen persistieren ohne Inhaltsänderung; Pläne ab aktuellem Frame und Randfälle zusätzlich in Plan-/Player-Tests |
| F200 | Auflösung | Test + Nativ | Alle sechs Auflösungen, Custom 1/40: tatsächliche Canvasmaße und sichtbare Pixel |
| F201 | Cache-Wiederverwendung | Test | Vollständig gerenderter Bereich startet sofort (`preview-run`); Rückgängig findet die alten Bilder wieder, identische Standbilder werden einmal gerendert (`preview_tests.rs`) |
| F202 | Cache nach Edit | Test | Nur Bilder mit sichtbarer Änderung werden neu gerendert; Eltern, Einstellungsebenen, Ausdrücke und Zeiteffekte berücksichtigt (`preview_tests.rs`). Wiedergabe stoppt, erhaltene Bereiche bleiben markiert (`use-playback`) |
| F203 | Cache nach Save | Teilprüfung: Test | Schlüssel hängt nur vom Bildinhalt ab; Änderungen ohne sichtbare Wirkung behalten alle Bilder (`preview_tests.rs`). Speichern selbst hat keinen eigenen Test |
| F204 | Abbruch bei Vorbereitung | Test + Nativ (alte Pipeline) | Sofortiger zweiter Start stoppt Vorbereitung, kein verspäteter Start (`use-playback`); fertige Bilder bleiben erhalten, neuer Auftrag ersetzt alten (`preview_tests.rs`) |
| F205 | Hintergrundfenster | Teilprüfung: Test | Player holt nach einer Pause im Hintergrund auf (`frame-player`). Vorbereitung im tatsächlich ausgeblendeten Fenster offen |
| F206 | Fehlerhafter Cache | Test | Unvollständiges Bild wird einmal gemeldet und beendet das Laden (`frame-loader`); native Fehler und ungültige Fortschrittsmeldungen sichtbar (`preview-session`) |
| F207 | Speichergrenze | Test | Älteste Segmente weichen, der gespielte Bereich nie; voller Cache spielt den fertigen Anfang und nennt dessen Länge (`frame_store.rs`, `preview_tests.rs`, `preview-run`) |

Nachtrag vom 22. Dezember 2026: F201–F207 beschreiben die neue Vorschau ([Vorschau-Rendering](../preview-performance.md)). Die Frontend-Tests dazu liefen für diesen Abgleich, die Rust-Tests nicht. Die nativen Nachweise in F192–F200 und F204 stammen aus Runde 33 mit der alten Pipeline und sind noch nicht wiederholt.

### Export und Renderliste

Quellbereiche: `export,RenderQueue`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F208 | Komposition wählen | Test + Nativ | Runde 30: zweite Komposition exportieren, Maße 64×64; aktive Editorkomposition bleibt erhalten |
| F209 | Ordner wählen | Test + Nativ + Visuell | Runde 56: tatsächlicher macOS-Dialog, eigenes Ziel übernehmen; zweiter Abbruch erhält den Pfad. Paralleler Picker/Export zusätzlich Test |
| F210 | Dateiname | Test + Nativ | Runde 29–31: Unicode-Dateiname, alle tatsächlichen Pfade entsprechen der Vorschau |
| F211 | Jedes Format einzeln | Test + Nativ | Runden 29–31: alle 14 Formate über Exportdialog; Dateien mit FFprobe geprüft, Bild-/Videodateien vollständig dekodiert |
| F212 | Mehrere Formate | Test + Nativ | Runde 30–31: alle 14 Formate gleichzeitig, alle Pfadvorschauen und tatsächlichen Dateien bestätigt |
| F213 | Kein Format | Test + Nativ | Kein Renderjob, deaktivierter Export und verständlicher Hinweis |
| F214 | Ungültiger Name | Test + Nativ | Ungültiger Name vor Jobstart blockiert; Zielpfad-/Windows-Namen zusätzlich Unit-Tests |
| F215 | Konflikt/Überschreiben | Test + Nativ | Wiederholter Export überschreibt eigene Ausgaben; importierte Projektquelle geschützt, SHA256 unverändert |
| F216 | Erweiterte Optionen | Teilprüfung: Test + Nativ | Halb, 20 fps, eigener Zeitbereich ergeben 64×36/2 Frames/0,1 s; Mono 96 kHz; ungültige FPS/Zeitgrenzen blockiert. Alle Alpha-/Blur-/Codecparameter-Kombinationen nicht vollständig geprüft |
| F217 | Hintergrundexport | Teilprüfung: Nativ | Export läuft im Hintergrund, UI bleibt sichtbar |
| F218 | Fortschritt | Test + Nativ + Visuell | Status direkt bei Aktion; alte Erfolgsmeldung bei neuem Fehler verborgen, normales/kompaktes Fenster geprüft |
| F219 | Abbruch | Teilprüfung: Test + Nativ | Nativer Export-Stopp; fehlgeschlagener Stopp mit Retry |
| F220 | Wiederholen | Test + Nativ | Runde 41: echter fehlgeschlagener Export, Ausgabe korrigieren, Zeilenmenü-Retry; H.264-Datei unabhängig per ffprobe bestätigt |
| F221 | Fehler | Test + Nativ + Visuell | Ungültiger Zielordner, abgelehnter Stopp, Quellschutz; verständliche Meldung mit optionalen technischen Details im Exportfooter |
| F222 | Renderliste leer | Test + Nativ + Visuell | Runde 41: Leerzustand, Rendern deaktiviert, Whitespace-Ziel blockiert; Entfernen stellt Leerzustand wieder her |
| F223 | Projektwechsel während Export | Test + Nativ | Runde 46: real laufender Export über UI-Befehl Neues Projekt beendet; Worker/Queue/alte Ergebnisse gelangen nicht in den neuen Kontext |

### Add-ons für Kurzvideos

Quellbereiche: `addons`, `cmd/addons` in der Engine. Stand 23. Dezember 2026, 15 Add-ons. Die Prüfung des früheren Text Match Cut steht in Prüfrunde 13.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F224 | Übersicht | Test + Nativ + Visuell | Tab „Add-ons“ und Startbildschirm, Suche, Kategorien, bewegte Vorschaubilder; hell, dunkel, 1000×700 und 1920×1080 |
| F225 | Text eingeben | Test + Nativ | Umlaute, Emojis, Arabisch, Hebräisch, sehr lange Wörter, 200 Wörter auf mehreren Seiten |
| F226 | Pflichtfeld leer | Test + Nativ | Knopf gesperrt, fehlendes Feld wird genannt, Projekt unverändert |
| F227 | Formate | Test + Visuell | Alle Add-ons in 9:16, 4:5, 1:1 und 16:9 gerendert und angesehen; sichere Ränder |
| F228 | Bildraten | Test | 23,976, 25, 29,97, 30 und 59,94: jeder Keyframe liegt auf einem Frame |
| F229 | Vorschau | Test + Nativ | Erstes Bild in unter einer Sekunde, 15 Bilder je Sekunde ohne erneutes Rendern der Oberfläche; reduzierte Bewegung startet angehalten |
| F230 | Vorschaufehler | Test | Unlesbare Antwort und fehlende Angaben als verständlicher Satz |
| F231 | Einfügen | Test + Nativ | Als eine Ebene im Video oder als neues Video, der Abspielkopf zeigt sie sofort; zu kurzes Video wächst samt Hintergrund und Fortschrittsbalken |
| F232 | Undo/Redo | Test + Nativ | Einfügen und Ändern je ein Schritt, für jedes Add-on |
| F233 | Später ändern | Test + Nativ | „Anpassen“ nach Speichern und Laden; Duplikate werden eigenständig, Änderungen von Hand werden vorher gemeldet |
| F234 | Tastatur | Test + Nativ | Suche, Karte, Dialog und Escape; Fokus kehrt zur Karte zurück |

### Account und Backend

Quellbereiche: `auth,convex`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F235 | Erstlogin | offen | — |
| F236 | Abgelehnter Login | Teilprüfung: Test | Runde 12: Auth-Gate blockiert initial abgelehnte Sitzung; reale Anmeldung offen |
| F237 | Profilinitialisierung | Teilprüfung: Test | Runde 12: Erster Profil-Sync blockiert bis Erfolg; kontrollierte Service-Antworten |
| F238 | Profilfehler | Teilprüfung: Test | Runde 12: Sync-Fehler und Retry, spätere Fehler ohne Editor-Remount |
| F239 | Reconnect | Teilprüfung: Test | Runde 12: Verifizierte Sitzung behält DOM/Eingaben bei kontrolliertem Convex-Reconnect |
| F240 | Tokenrefresh | Teilprüfung: Test | Runde 12: Kontrollierter Refresh-Status, frische Desktop-Tokens; externer Tokenzyklus offen |
| F241 | Abmelden | Test + Nativ | Runde 43: offener Entwurf, nativer Save/Abbruch und kontrollierte Auth-Fehler/Retry; echte externe Sitzung bleibt offen |
| F242 | Benutzerwechsel | Teilprüfung: Test | Runde 12: Neuen Benutzer bis frischer Backendprüfung isolieren; alter Input wird entfernt |
| F243 | Offline | Teilprüfung: Test | Runde 12: Lokale Eingaben bei kontrolliertem Backendverlust erhalten; externes Offline offen |
| F244 | Backendfehler | Teilprüfung: Test | Runde 12: Backendstatus/Profilfehler durch kontrollierte Antworten geprüft |
| F245 | Sitzungsprüfung | Teilprüfung: Test | Runde 12: Initiale Sitzung validieren, erneuter Login erfordert neue Prüfung |

### Einstellungen und Desktop

Quellbereiche: `preferences,desktop`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F246 | Hell/Dunkel/System | Test + Nativ + Visuell | Runde 39: Hell/Dunkel/System anwenden, aktiver Zustand und System-Media-Query abgeglichen |
| F247 | Theme speichern | Test + Nativ | Runde 39: alle drei Werte im tatsächlichen LocalStorage bestätigt; ursprüngliche Präferenz wiederhergestellt |
| F248 | Systemstatus | Teilprüfung: Test + Nativ | Desktopinfos und nicht konfiguriertes Update nativ; Backenddiagnostik im Router-Test, echte Serverzyklen separat |
| F249 | Updateprüfung | Test | Update-Hook: automatische/manuelle Prüfung, Authentifizierung, parallele Requests und Ressourcenfreigabe; kein echter Release-Endpunkt |
| F250 | Kein Update | Test | Update-Hook: kein Update ergibt current mit Prüfzeitpunkt |
| F251 | Update verfügbar | Test | Update-Hook: verfügbare Version ohne automatischen Download/Installation |
| F252 | Downloadfehler | Test | Update-Hook: Signatur-/Downloadfehler blockiert Installation, Retry erfolgreich; Details enthalten keinen Token |
| F253 | Installation | Teilprüfung: Test | Installation nur explizit nach erfolgreichem Download und Speicherschutz; echter signierter Release nicht installiert |
| F254 | Neustart mit Dirty-Projekt | Test + Nativ | Runde 40: fünf offene Entwurfsformen vor Schutz übernehmen, laufende Befehle abwarten, ungültige blockieren. Natives Beenden mit Abbrechen/Save; echten Updateneustart nicht ausgeführt |
| F255 | Native Menüs | Test + Nativ | Runde 15: tatsächliches macOS-Undo/Redo/Quit; Popup-Priorität und native IPC |
| F256 | Fenster schließen | Test + Nativ | Runden 15/16: echter Close-Request mit Dirty-Prompt, mit/ohne Desktop-Sitzung |
| F257 | Quit abbrechen | Test + Nativ | Abbrechen erhält Projekt; Verwerfen beendet QA-Prozess; Installation/Unmount im Test |

### Barrierefreiheit und Konsistenz

Quellbereiche: `interaction,motion`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F258 | Tastatur ohne Maus | Teilprüfung: Test + Nativ | Befehlssuche, Panel-Separatoren und viele Editorkürzel nativ; vollständiger mausloser Durchlauf aller Bereiche weiter offen |
| F259 | Tooltip Hover/Fokus | Teilprüfung: Test | IconButton: Hover/Fokus, Titel, Platzierung, Disabled und geteilte Tooltip-Zeiten; nicht jede Instanz einzeln nativ durchlaufen |
| F260 | Icon-Namen | Teilprüfung: Test | Gemeinsame IconButton-Pflichtprops und Komponentenregressionen; Vollständigkeit aller spezialisierten Controls separat |
| F261 | Popup-Fokusrückgabe | Test + Nativ | Erstellung/Übersicht/Suche/Einstellungen: Escape und Fokus zurück; nicht auf jede externe OS-Oberfläche übertragen |
| F262 | Dropdown-Tastatur | Test + Nativ | Runde 59: physisch Home/End/Pfeil hoch/Escape im Bildformat; Auswahl und Auslöserfokus erhalten. Enter, numerische/Nullauswahl und Busy zusätzlich Test |
| F263 | Reduced Motion | Teilprüfung: Test | MotionProvider/Panel ohne räumlichen Eingang; CSS-Regeln für Popups/Separatoren geprüft. Native Systempräferenz weiter offen |
| F264 | Kontrast | Teilprüfung: Test + Nativ + Visuell | Runde 44: acht reale Textpaare in Hell/Dunkel, sechs zu schwache korrigiert; Token-Paare zusätzlich Test. Kein vollständiges WCAG-Audit aller Zustände |
| F265 | Scroll/Überlagerungen | Teilprüfung: Nativ + Visuell | Runden 39/41: Header/Panele/Popups bei vier Größen, neue Renderliste und Route; nicht jede verschachtelte Scrollposition |
| F266 | Ladezustand | Test | Renderliste/Update/Editor: Ladezustände, gesperrte Aktionen und verspätete Antworten; tatsächliche langsame externe Auth-Verbindung separat |
| F267 | Leerer Zustand | Test + Nativ + Visuell | Leeres Projekt, Projekt-/Effekt-/Befehlssuche, gefilterte Timeline und Renderliste über einzelne Prüfrunden |
| F268 | Fehlerzustand | Test + Nativ | Native ungültige Medien/Pfade/Exporte/Playback, lokale Feldfehler und Retry; externe Auth-/Serverausfälle separat |
| F269 | Keine redundanten Aktionen | Teilprüfung: Test + Visuell | Projektpanel, Vorschau, Text-Erstellung und Schnellanimationen konsolidiert; weitere Bereiche offen |

### Technische Grenzen

Quellbereiche: `engine,queue`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F270 | Parallele Befehle | Test | Queue und useEditor: parallele Befehle serialisiert; Save wartet auf laufende Änderungen |
| F271 | Queue nach Fehler | Test | Queue setzt nach abgelehnter Operation fort; wartende Idle-Aufträge werden freigegeben |
| F272 | Seek-Coalescing | Test | Nur benachbarte ausstehende Seeks derselben Komposition zusammenfassen; Writes und andere Kompositionen erhalten |
| F273 | Kaputte IPC-Antwort | Test | Engine-/Pixel-/Update-Schemata: kaputte Snapshots, Parameter, Pakete und ausbleibende Binärlieferung ablehnen |
| F274 | Veraltete Antwort | Test + Nativ | Kontextgenerationen und A/B/A bei Entwürfen, Effekten, Tracking/Vorschau; native Kontextwechsel in Runden 32/37/38 |
| F275 | Unmount während Request | Test | Unmount-/Sitzungswechsel während Updates, Vorschau und Property-Anfragen; Ressourcen-/Kontextschutz separat abgesichert |
| F276 | Fehlende Engine | Test | Browser ohne native Engine liefert verständlichen Desktop-Hinweis, keine vorgetäuschte Renderfunktion |
| F277 | Batch teilweise fehlgeschlagen | Teilprüfung: Test + Nativ | useEditor synchronisiert teilweise geänderten Zustand nach Fehler; nativer Teilimport in Runde 20. Nicht jede Batch-Kombination abgedeckt |
| F278 | Resynchronisierung | Test | Fehlgeschlagener kombinierter IPC-Auftrag holt Zustand und Frame separat; unbekannte Command-Revision löst Resynchronisierung aus |
| F279 | Kein Secret im Fehlertext | Teilprüfung: Test + Nativ | Auth-/Updatefehler verbergen kontrollierte private Token-/Sitzungsdetails. Native Account-Fixture bestätigt generischen Fehlertext; keine pauschale Garantie für jede Engine-Erweiterung |

## Befundregister

| ID | Art | Priorität | Reproduktion / Problem | Ziel | Zustand |
|---|---|---|---|---|---|
| UX-001 | Doppelung | P1 | Transport im Viewer und nochmals im Vorschauoptionen-Popup | Ein Transport; Popup enthält Einstellungen | korrigiert; Tests + Nativ |
| UX-002 | Doppelung | P1 | Projektaktionen bieten eigenen Export neben Exportdialog | Ein Exportablauf mit Fortschritt und Fehlerbehandlung | aus Projektpanel entfernt; Tests + Visuell |
| UX-003 | Doppelung | P1 | Projektaktionen bieten weitere Suche, Medienliste und Ebenenerstellung | Projektpanel für Medien, Timeline für neue Ebenen | korrigiert; Tests + Visuell |
| BUG-001 | Befehle | P1 | Preview-Auflösung „Benutzerdefiniert“ ohne Eingabe des Skalierungsfaktors | Faktor 1–40 im Popup wählen | korrigiert; Tests + Nativ |

## Ergebnisgrenzen

Nicht behaupten, dass jedes Feature sauber ist, solange hier offene Einträge bestehen. Windows, echte Auth-/Offline-Zustände und Betriebssystemdialoge benötigen passende Laufzeitbedingungen. Nicht vorhandene Funktionen werden nicht als getestet eingestuft.

Inventar: 279 einzelne Prüfpunkte in 23 Bereichen.

## Prüfrunde 1 — Projektpanel und Vorschauoptionen

- 19 Tests in sechs Dateien erfolgreich (`PreviewPanel`, `PreviewControls`, `ProjectWorkspace`, native Importweiterleitung, Router und Einstellungslayout).
- Separater nativer Lauf: sechs Abläufe erfolgreich. Neu geprüft: Vorschau-Popup ohne doppelten Transport, Faktor 1:40 über Dropdown speichern und mit der echten Engine zurücklesen.
- Weitere native Abläufe: Property übernehmen/Seek ohne Remount, echte Timeline-Reiterwechsel, Formebene erstellen, Undo/Redo, letzte Komposition schließen bei erhaltenem Projektpanel.
- Aktuelle Desktopaufnahme betrachtet: Projektpanel und Vorschau-Popup, Ausrichtung/Abstände/Überlagerungen geprüft. Die Aufnahme zeigt den Light-Modus. Weitere Fenstergrößen sind offen.
- Zusätzlicher Bug korrigiert: abgelehnte oder geworfene Änderungen der Vorschauoptionen zeigen einen lokalen Fehler statt still zu scheitern.
- Die Ausgangssuite wurde während laufender Vorarbeiten gestartet und hatte Timeouts; sie ist kein belastbarer Abschlussnachweis. Export und Schnitt bestanden anschließend isoliert (6 Tests). Frische Gesamtsuite auf unverändertem Stand läuft separat.
- Typecheck nach dieser Runde erfolgreich. Der Router-Test deckt nun die klar benannte Rückkehr „Zum Editor“ ab.
- Der alte `ProjectPanel`-Baustein bleibt als unbenutzte Altimplementierung im Repository, wird aber nicht mehr in der Anwendung eingebunden. Seine Entfernung samt alter Tests und Styles wird separat geprüft, damit vorhandene fremde Änderungen nicht verloren gehen.

Ergänzende Listen: [Testdateien](test-inventory.md), [deklarierte Engine-Befehle](engine-command-inventory.md). Die offenen Fälle werden durch diese erste Runde nicht pauschal als bestanden markiert.

Build: `bun run build` erfolgreich; Warnung zum großen Hauptbundle bleibt als Performance-Befund offen. Zusätzliche Screenshotversuche am gehaltenen nativen Testfenster scheiterten zweimal mit `screencapture: timed out draining stderr`; dafür wird kein visueller Prüferfolg behauptet. Die vorher betrachtete aktuelle Aufnahme ist `/tmp/l8-solo-native.png`.

## Verifizierter Stand nach Runde 1

- `bun run test --maxWorkers=4 --testTimeout=20000`: **629/629 Tests in 136 Dateien erfolgreich**, 53,22 s. Das Test-Timeout wurde für die ausgelastete Entwicklungsmaschine nur im Aufruf erhöht; keine Projektkonfiguration geändert. Dies sind Funktionstests, kein Performance-Nachweis.
- `bun run typecheck`: erfolgreich.
- `bun run build`: erfolgreich; Bundlegrößenwarnung offen.
- Nativer Testlauf: **6/6 Abläufe erfolgreich** (siehe oben).
- Die zuvor beanstandete Beschriftung im Einstellungslayout ist nun konsistent mit dem Routertest; der vollständige Lauf wurde nach dieser Testkorrektur erneut erfolgreich ausgeführt.
- Solo-Commits: `9e0b658` Inventar, `19ae937` erste Korrekturen, `da08e20` Nachweise.

**Weiter offen:** vollständige manuelle und native Einzelprüfung der übrigen Features und Edge Cases, dynamische Engine-/Effektfunktionen, weitere Doppelungen, mehrere Fenstergrößen sowie echte Login-/Offline-/Windows-Bedingungen. Grüne automatisierte Tests ersetzen diese Arbeit nicht. Vorhandene noch uncommittete Änderungen aus dem vorausgehenden Umbau wurden nicht pauschal mitgesichert.

## Prüfrunde 2 — Projektwechsel, Komposition und Tastatur (Solo, 3. November)

### Bestätigte und korrigierte Bugs

| ID | Befund | Reproduktion / Nachweis | Korrektur |
|---|---|---|---|
| BUG-002 | Globales Kürzel verdrängt Panelkürzel | Zwei aktivierte Befehle mit gleichem Chord, Application zuerst, Fokus Timeline: falscher Befehl. Neuer Test scheiterte vorher. | Ein Listener je normalisiertem Chord; fokussierter Panelbefehl hat Vorrang, sonst globaler Fallback. |
| BUG-003 | Explizites Kürzel löst zusätzlich Standardwerkzeug aus | `V` auf Duplizieren legen: zusätzlich Auswahlwerkzeug ausgelöst. Neuer Test scheiterte vorher. | Engine-Belegung und Standardbelegung gemeinsam auflösen; genau eine Aktion. Panelbelegung lässt den Standard außerhalb ihres Panels zu. |
| BUG-004 | Palette umgeht Busy-/Enabled-Prüfung | Zurückgegebene Palette-Aktion bei Busy beziehungsweise deaktiviertes `comp.new` aufrufen. Neuer Test scheiterte vorher. | Gemeinsame Dispatch-Prüfung für Sichtbarkeit, Sitzung, Busy und Befehlsverfügbarkeit. |
| BUG-005 | Doppelte Kompositionseinstellungen | Zweimal Submit, während das erste Promise offen ist: zwei Engine-Aufrufe. Neuer Test scheiterte vorher. | Lokale Sperre bis zum Abschluss; auch programmatischer Submit bei Busy blockiert. |
| BUG-006 | Veralteter Speicherfehler in anderer Komposition | Speichern A starten, zu B wechseln, Speichern A schlägt fehl: Fehlermeldung erscheint bei B. Neuer Test deckt den Wechsel ab. | Antwort nur für die noch aktuelle Komposition anzeigen. |
| BUG-007 | Lesbare zuletzt verwendete Projekte verschwinden bei Schreibfehler | Storage liefert gültige Liste, `setItem` wirft QuotaExceeded: Liste blieb leer. Neuer Test scheiterte vorher. | Lesbare Daten zuerst im Zustand übernehmen, Schreibfehler separat anzeigen. |
| BUG-008 | Storagefehler bleibt nach Wiederherstellung sichtbar | Erstes Lesen schlägt fehl, später erfolgreiches StorageEvent: alte Meldung blieb. Neuer Test scheiterte vorher. | Erfolgreiches Neuladen entfernt die veraltete Meldung. |

### Zusätzliche Prüfungen

- 67 Bereichstests für Übersicht, Kompositionsdialog/-validierung, Schutz ungespeicherter Projekte, Dateidialoge und Tastatur erfolgreich, anschließend zusätzliche Fallback-Abdeckung ergänzt.
- Vorher/Nachher: Die ersten drei Tastaturregressionen, zwei Formularregressionen und zwei Storage-Regressionsfälle schlugen vor der jeweiligen Korrektur fehl. Eine isolierte Escape-Popup-Testprobe bestand bereits vorher; dafür wird kein Produktbug behauptet.
- Der native Prüflauf wurde um ungültige Maße (3 px), Unicode-Namen, Speichern ohne Feld-Remount und Undo ergänzt.
- Drei aufeinanderfolgende native Läufe: jeweils sieben Abläufe erfolgreich. Die Testauswahl berücksichtigt bereits gespeicherte benutzerdefinierte Vorschaufaktoren.
- Der zwischenzeitliche Escape-Timeout war ein Automationsfehler: Das Skript wartete nicht zuverlässig auf das Dropdown-Unmount und sendete die Taste an `document`. Die Prüfung wartet jetzt auf dessen Schließen und sendet an das fokussierte Element. Die Dropdown-Schließung wurde nicht durch einen direkten Aufruf umgangen.
- Testhygiene verbessert: Vorschauauflösung und benutzerdefinierter Faktor werden nach erfolgreichem oder fehlgeschlagenem Lauf wiederhergestellt. Der Prüflauf verwendet weiterhin ein separates Engine-Projekt.
- Noch keine vollständige Freigabe für alle Projekt-/Kompositions-/Tastatur-Edge-Cases: Plattformvarianten, tatsächliche Betriebssystemdialoge und alle benutzerdefinierten Keymaps bleiben zusätzliche Prüfaufgaben.

Abschlussnachweis für Runde 2:

- Gesamtsuite: **637/637 Tests in 138 Dateien erfolgreich** (`bun run test --maxWorkers=4 --testTimeout=20000`, 24,92 s).
- `bun run typecheck` und `bun run build` erfolgreich. Die bestehende Warnung zur Hauptbundlegröße bleibt offen.
- Native Wiederholung: **3 × 7 Abläufe erfolgreich**. Vorschaupräferenzen werden wiederhergestellt.
- Aktuelle Desktopaufnahme betrachtet: [Editor nach Runde 2](screenshots/round2-editor.png). Panelabstände, Ausrichtung und Überlagerungen sind im aufgenommenen Fenster unauffällig; daraus wird keine Freigabe für sämtliche Fenstergrößen abgeleitet.
- Implementierung getrennt gesichert: `7cafdca` Tastatur, `6f75282` Kompositionseinstellungen, `b04e7b5` zuletzt verwendete Projekte.
- Rest des Inventars bleibt offen. Nächster Schwerpunkt: Timeline-Schnitt/Trim, Keyframes und Exportabbrüche einschließlich wiederholter Bedienung und Fehlerpfaden.

## Prüfrunde 3/4 — Timeline, Export, Keyframes und Tracking (Solo)

| ID | Priorität | Reproduzierter Befund | Korrektur und Nachweis |
|---|---|---|---|
| BUG-009 | P1 | Zweiter Pointer überschreibt/beendet aktiven Timeline-Drag | Nur aktive Pointer-ID verarbeitet; Regression vorher rot, nachher grün |
| BUG-010 | P2 | Stift-Release ohne Move-Event verwirft Verschiebung | Endposition beim Release berücksichtigen; Regression vorher rot |
| BUG-011 | P1 | Clip-Eingaben remounten nach Speichern/Undo | Stabiler Komponenten-Key, Backend-Änderungen im Draft synchronisieren; Test + Nativ |
| BUG-012 | P1 | Clip-Submit mehrfach möglich; Fehler bleibt unsichtbar | Lokale Sperre, gesperrte/ungültige/unveränderte Eingaben ablehnen, Fehler mit erhaltenem Draft |
| BUG-013 | P1 | Export-Stopp mit abgelehntem Promise erzeugt unbehandelte Ablehnung | Lokale Fehlermeldung und erneuter Versuch; Regression vorher rot |
| BUG-014 | P1 | Mehrere Ordnerdialoge; Export nutzt alten Ordner bei offenem Picker | Picker sperren und Export bis zur Auswahl blockieren; Regression vorher rot |
| BUG-015 | P2 | Geschlossener Exportdialog lädt/pollt Renderliste | Query nur bei offenem Dialog aktiv; Regression vorher rot |
| BUG-016 | P2 | Export akzeptiert 0,5 fps trotz zugesagter Mindestbildrate 1 | Validierung an Formulargrenze angleichen; Regression vorher rot |
| BUG-017 | P1 | Drop akzeptiert gesperrte Clips, falsche Spurart und nichtendliche Zeiten | Eingangsprüfung, Frame-Raster und Kompositionsgrenzen; zwei Regressionen vorher rot |
| BUG-018 | P1 | Tracking-Punkt bleibt nach Ziel-/Kompositionswechsel erhalten | Punkt an Komposition, Ziel und Zeit binden; Sperre/fehlende Quelle invalidiert ihn |
| BUG-019 | P1 | Mehrere Tracking-Analysen, Ablehnung ohne lokale Fehleranzeige | Lokale Sperre und Fehlerbehandlung mit Retry; Regression vorher rot |
| UX-004 | P2 | Text-Erstellung zusätzlich in Spuransicht | Doppelten Text-Button entfernt; zentrales Ebenenmenü bleibt |

Bisher ausgeführte Nachweise dieser Runde:

- Vor Erweiterung um Drop/Tracking: Gesamtsuite **646 Tests in 142 Dateien**, Typecheck erfolgreich. Tauri-Library: **50 erfolgreich, 5 ignoriert**.
- Timeline einschließlich neuer Drop-Fälle: **51 Tests in 18 Dateien** erfolgreich; Viewer einschließlich Tracking: **39 Tests in 8 Dateien** erfolgreich.
- Nativer Lauf: **13 Abläufe erfolgreich**. Zusätzlich zu den bisherigen sieben: Keyframe-Erstellung/Easy-Ease/Löschen/Undo, Clip-Zeiten mit Fokus-/DOM-Erhalt, Hintergrundexport mit Stopp und ungültigem Zielordner, alle sechs Ebenentypen, elf Ebenenschalter jeweils mit Undo sowie Tracking-Punkt und Abbruch.
- Tracking-Quelle für diesen Lauf ist ein importiertes Standbild. Eine echte bewegte Videoanalyse wird damit ausdrücklich nicht bestätigt.
- Zwischenzeitlicher Automationsfehler beim Export: Ein zweiter Lauf klickte, bevor die Renderlisten-Abfrage abgeschlossen war. Der Prüflauf wartet jetzt auf den aktivierten Submit-Button; kein weiterer Produktbug daraus abgeleitet.
- Aktuelle Aufnahmen bei 1440×960 und 1100×760 betrachtet: Panelabstände, Ausrichtung und Überlagerungen unauffällig. Addon-Dialog mit ausgeklappten Optionen betrachtet: Inhalt scrollbar, Bedienelemente erreichbar. Andere Größen und Dark Mode bleiben gesonderte Prüfaufgaben.
- Gesichert: `d26bf34` Export, `ba7bd19` Clip-/Pointer-Verhalten, `32542ab` Clip-Drop.

Die Prüfung läuft weiter. Offene Inventarzeilen sind weiterhin keine Freigabe.

Nachweise nach den ergänzenden Korrekturen:

- Gesamtsuite: **654/654 Tests in 147 Dateien** erfolgreich (111,92 s bei gleichzeitigem Rust-Build); Typecheck erfolgreich.
- Produktionsbuild erfolgreich; bestehende Bundlegrößenwarnung offen.
- Engine-Host separat: **25 Library- und 41 Integrationstests erfolgreich**. Zusätzlich läuft die Prüfung der Engine-/Effekt-/Projekt-/Export-Crates.
- Der erste Gesamtlauf dieser Runde hatte **einen echten Fehler** im zwischenzeitlich erweiterten Zweit-Pointer-Test: Schon Pointer-Down eines zweiten Fingers konnte die Geste ersetzen. Ergänzende Sperre in `55c0d74`; der frische vollständige Lauf ist grün.
- `264a5ff` sichert Tracking-Korrekturen. `fc17a44` entfernt die doppelte Schnellanimation im Eigenschaften-Panel und benennt den einzigen Einstieg „Effekte & Vorlagen“. Regression bestätigt die Abwesenheit der zweiten Oberfläche; Animationsfunktionen bleiben in der Bibliothek erreichbar (UX-005).
- Visuell betrachtet: [Editor](screenshots/round3-editor.png), [kompaktes Fenster](screenshots/round3-compact.png), [Addon-Optionen](screenshots/round3-addon.png), [Tracking](screenshots/round4-tracking.png), [Tracking kompakt](screenshots/round4-tracking-compact.png), [Effektdetails](screenshots/round4-library-selected.png), [einziger Animationsbereich](screenshots/round4-animation.png).
- Die fünf ignorierten Tauri-Tests sind explizite Profiling-/Timing-Experimente (PNG, Preview, Export). Sie wurden nicht als Funktionstests bestanden gezählt.

## Prüfrunde 5/6 — Inspector, Effektinstanzen und Projektdateien

| ID | Art / Priorität | Bestätigter Befund | Korrektur |
|---|---|---|---|
| BUG-020 | Fehleranzeige / P2 | Abgelehnter Engine-Aufruf wird als ungültige Zahl bezeichnet | Eingabevalidierung und Engine-Fehler getrennt; zwei gezielte Regressionen vorher rot |
| BUG-021 | Veraltete Antwort / P2 | Fehlgeschlagene Property-Änderung meldet sich nach Seek am neuen Zeitpunkt | Fehler nur für die weiterhin aktuelle Quelle zeigen |
| BUG-022 | Dateien / P1 | XML-Projekte werden mit Leerzeichen im Elementnamen geschrieben und sind nicht wieder lesbar | Gültiger Root `L8EngineProject`; alte `EffectCraftProject`- und bereits fehlerhaft geschriebene `L8 EngineProject`-Dateien einlesen |
| BUG-023 | Dateidialog / P1 | XML-Projekte im Öffnen-Filter nicht wählbar; Projektkopien ohne nativen Picker | XML-Filter und native Dialoge für normale/XML-Kopien; Vorschlag mit separatem Kopienamen |
| BUG-024 | Befehlsweiterleitung / P1 | Dateibefehl ohne vorhandenes Shortcut-Binding umgeht nativen Picker und öffnet stattdessen Dateipfad-Eingabe | Palette und Tastatur verwenden denselben Dispatch; nativ reproduziert und nachher geprüft |
| UX-006 | Auffindbarkeit / P1 | Kein gezieltes Entfernen einer einzelnen Effektinstanz im Inspector | Kontextmenü direkt am Effekt: Zurücksetzen, Duplizieren, Entfernen; Tastatur und Fokus-Rückgabe geprüft |

Nachweise:

- Inspector-Fokus-/Draft-Änderungen einzeln geprüft und in `b3cf71d` gesichert. Ergänzende Tests: Verbindungsfehler statt Eingabefehler sowie verspäteter Fehler nach Seek. Bestehende Tests bestätigen Vektor-/Scalar-Fokus, Blur, Enter und Escape.
- Neues Effektmenü in `6cba935`: sechs UI-Tests einschließlich Pending, abgelehnter/geworfener Änderung, Tastatur und Escape-Fokusrückgabe. Nativer Ablauf: Gaussian Blur anwenden, Blurriness 10 setzen, zurücksetzen, duplizieren, genau eine Instanz entfernen, Undo. [Aktuelle Aufnahme](screenshots/round5-effect-menu.png).
- Gesamtsuite nach diesen Inspector-/Effektänderungen: **662 Tests in 149 Dateien erfolgreich** (25,18 s). Typecheck erfolgreich. Danach kamen die gesondert geprüften Datei-/Routingfälle hinzu; dafür wird dieser ältere Gesamtstand nicht erweitert behauptet.
- Engine-Kern: **1019 erfolgreich, 5 ignoriert**. Effekte: **542 erfolgreich, 1 ignoriert**. Projekt-/Export-Crates: **31 + 78 + 47 erfolgreich, 1 ignoriert**. Engine-Host zuvor **25 + 41 erfolgreich**. Tauri-Library nach der XML-Korrektur erneut **50 erfolgreich, 5 ignoriert**.
- Die ersten breiteren Rust-Läufe fanden sieben XML-Folgefehler, eine fehlende vendorte README, den nicht neu erzeugten Branding-Text im Effektkatalog und einen falsch umbenannten PostScript-Namen im Font-Testdatensatz. Die Effektzahl war bereits 308; der Katalog wurde über seinen Generator aktualisiert. Der falsche Font-Testname war kein bestätigter Font-Loader-Bug.
- XML-Fix `6b501e8` deckt normalen Roundtrip, tiefe Verschachtelung, Legacy-Namen und die bereits geschriebene fehlerhafte Variante ab. `rustfmt --check` für die geänderte XML-Implementierung erfolgreich. Dokumentation/Testdatensatz in `c72d608` gesichert.
- Dateien/Routing: **16 Bereichstests** für Pfade, Dialoge und Projektschutz, danach **38 Bereichstests** für Palette, Shortcuts, Editor und Dialoge sowie Typecheck erfolgreich. Implementierung: `3ad0f9f`, `1f11b36`.
- Tatsächlicher macOS-Dialog: XML-Speicherdialog abbrechen; erneut öffnen und separate Kopie speichern; die Datei mit Python ElementTree unabhängig als gültiges XML prüfen; Datei im nativen Öffnen-Dialog auswählen; Dirty-Projektschutz abbrechen und unveränderte Komposition bestätigen; erneut auswählen, das separate Testprojekt verwerfen und Kopie öffnen. Komposition, zwei Ebenen, Deckkraft 32 und zwei Keyframes bleiben erhalten. [Geöffnete XML-Kopie](screenshots/round6-xml-opened.png).
- Der native Prüfharness wurde mit dem aktuellen Rust-Code neu gebaut. Er nutzt weiterhin ausschließlich eine eigene Engine-Sitzung. Die erzeugte XML-Datei wurde nach der Prüfung gezielt gelöscht; Vorschaupräferenzen, Effektverlauf und Liste letzter Projekte wurden wiederhergestellt.
- Zwischenzeitlicher Effektmenü-Timeout war ein Automationsfehler: Der Harness klickte vor Freigabe des lokalen Pending-Zustands. Er wartet jetzt auf einen aktivierten Auslöser und das vorige Menü-Unmount. Auch fehlgeschlagene AX-Textinjektion wird nicht als Produktfehler gezählt; dieselbe Palettensuche funktionierte mit echten Tastaturereignissen.

### Nächste konkrete Prüfpunkte

- [x] Palette: `effect.apply` und andere parametrisierte Befehle dürfen ohne Auswahl der Parameter keinen leeren Engine-Aufruf auslösen.
- [x] Kompositionseinstellungen aus Palette/Shortcut müssen zum bestehenden Formular führen; zweites JSON-Formular prüfen und entfernen.
- [ ] Alle vier Schnellanimationen mit beiden Richtungen und drei Dauern nativ durchgehen; Ende der Komposition, bestehende Animation und Undo prüfen.
- [ ] Texte, Pfade und Verläufe im Inspector: Roh-JSON als Standardbedienung auf Anfänger-Verständlichkeit prüfen; notwendige Detailbedienung sinnvoll aufklappen.
- [ ] Globales Speichern bei fokussiertem Eingabefeld einschließlich noch nicht übernommener Werte prüfen; derzeit bewusst nur ein Code-Prüfverdacht.
- [x] Runtime-Befehlsinventar mit der statischen Liste abgleichen; die Palette zeigte 755 Einträge einschließlich UI-Aktionen, das statische Inventar allein ist keine vollständige Abdeckung.

Frischer Integrationslauf nach Runde 6: **14 native Abläufe erfolgreich** einschließlich Effektinstanzen und Tracking-Punktauswahl, mit neu gebautem Tauri-Harness und wiederhergestellten Präferenzen. Die eigentliche Videoanalyse bleibt gesondert offen.


Runtime-Abgleich: Die native Engine registriert **745 Befehle**. Das ursprüngliche statische Inventar erfasste 634 Deklarationen nur im Befehlsverzeichnis; 111 zusätzliche Abfragen/Registrierungen anderer Module fehlten dort. Die Palette ergänzt zehn UI-Aktionen. Das [Befehlsinventar](engine-command-inventory.md) enthält jetzt alle 745 IDs samt Quellbereich und 33 ausdrücklich begrenzten nativen Einzelnachweisen. [Runtime-Metadaten](runtime-command-inventory.json) halten Parameter und erforderliche Felder fest. Die 225 Schemas mit erforderlichen Parametern sind eine Priorisierung für weitere Bedienprüfungen, keine pauschale Bugliste; die Schema-Quelle enthält überwiegend noch keine Feldtypen.


## Prüfrunde 7 — Befehlswege und gerenderte Animationen

| ID | Priorität | Bestätigter Befund | Korrektur und Nachweis |
|---|---|---|---|
| BUG-025 | P1 | Effekt-/Animationsbefehl ohne Parameter führt zu leerem Engine-Aufruf bzw. technischem Parameterformular | Vorhandene Bibliothek öffnen und Suche fokussieren; ausdrücklich konfigurierte Effekt-/Presetparameter bleiben direkt ausführbar |
| BUG-026 | P1 | Schnell geänderte Richtung und Dauer überschreiben einander im selben React-Batch | Funktionale State-Updates; Regression vor Korrektur fehlgeschlagen |
| UX-007 | P2 | Kompositionseinstellungen aus der Palette öffnen einen zweiten technischen Dialog | Vorhandenes Kompositionsformular fokussieren; Tastaturreihenfolge bleibt erhalten |

- Gesamtsuite: **672 Tests in 151 Dateien erfolgreich**, Typecheck und Produktionsbuild erfolgreich. Bundlegrößenwarnung weiterhin offen.
- Nativer Prüflauf: **16 Abläufe und 24 Animationskombinationen** erfolgreich. Alle vier Schnellanimationen × Ein-/Ausblenden × 0,3/0,6/1 s prüfen Key-Zeiten, Deckkraft, genaue Positions-/Skalenwerte, Undo in einem Schritt und tatsächliche PNG-Pixel am Anfang/Ende. Die Frame-Abfrage verändert die Editorzeit nicht. Letzter Frame zeigt einen Fehler ohne Mutation; nach Zurücksetzen des Abspielkopfs gelingt der erneute Versuch.
- Vorhandene Animationen und gesperrte Ziele sind damit noch nicht vollständig nativ bestätigt. Die 68 Bibliotheksvorlagen sind von den vier Schnellanimationen zu unterscheiden.
- Palette nativ: Kompositionsformular, Effektbibliothek und Animationsbibliothek ohne leeren Engine-Aufruf erreichbar. Expertendefinitionen mit festen Parametern zusätzlich durch zwei Tests abgesichert.
- Frische Aufnahmen betrachtet: [1440×960](screenshots/round7-animation.png), [1100×760](screenshots/round7-compact.png). Keine überlagerten Controls; Bibliothek und Timeline scrollbar. Kleinere Fenster und weitere Darstellungszustände bleiben offen.
- QA-Wartebedingung gegen gedrosseltes `requestAnimationFrame` in einem verdeckten WebView abgesichert. Das war ein Harness-Warteproblem, kein bestätigter Produktstillstand. Präferenzen vor Screenshot-Halt wiederhergestellt.


## Prüfrunde 8 — Timeline-/Canvas-Tastaturkonflikte

| ID | Priorität | Bestätigter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-027 | P1 | Benutzerdefiniertes C führt seinen Befehl aus und aktiviert zusätzlich Schneiden | Zentrale Tastaturentscheidung; Timeline empfängt Werkzeugaktionen ohne eigene globale Hotkeys; Integrationstest vorher rot |
| BUG-028 | P1 | Canvas fängt Werkzeugtasten unabhängig von der Keymap ab; Escape erreicht nach Canvas-Fokus die Timeline nicht | Lokale Werkzeugbelegung entfernt; laufende Geste wird weiterhin lokal abgebrochen; Idle-Tasten an zentrale Steuerung; Regression vorher rot |
| BUG-029 | P1 | Im Engine-Default belegtes Escape für den nicht unterstützten 3D-View blockiert Abbruch/Playback-Stopp | Bei nicht unterstützter Belegung vorhandenen Frontend-Fallback ausführen; unterstützte Benutzerbefehle behalten Vorrang; Regression vorher rot |

- **46 gezielte Tests** für Shortcuts, Timeline und Canvas erfolgreich; **677/677 Gesamttests in 152 Dateien**, Typecheck erfolgreich.
- Nativer Tastaturlauf mit der tatsächlichen Engine-Keymap erfolgreich: C → Schneiden, V → Auswahl, C → Escape → Auswahl nach Canvas-Fokus, C im Kompositionsnamen ohne Werkzeugwechsel. Unterstützte benutzerdefinierte C-/V-Belegungen und Busy-Zustand zusätzlich im Integrationstest geprüft.
- Zwei native Zwischenläufe fanden die Canvas-/3D-Escape-Folgefehler; sie werden nicht als bestandene Läufe gezählt. Der Harness hat nach beiden Fehlern Präferenzen wiederhergestellt.
- [Aktuelle Aufnahme des Schneidemodus](screenshots/round8-cut.png) betrachtet: Werkzeugindikator, Hinweis und Esc-Beschriftung passen in die Toolbar; keine Überlagerung.
- `c1fbd2c` sichert die Korrektur. Die Prüfung des tatsächlichen Schnitt-/Trim-Ablaufs und weiterer individuell geänderter Keymaps läuft weiter.


## Prüfrunde 9 — Medien-Fallback und Texteigenschaften

| ID | Priorität | Reproduzierter Befund | Bearbeitung |
|---|---|---|---|
| BUG-030 | P2 | Bild-Element zeigt bei nicht dekodierbarer Thumbnail-Antwort dauerhaft ein kaputtes Bild | Ersatzanzeige bei Bildfehler, neue Quelle erholt sich; Regression vorher rot, danach grün |
| UX-008 | P1 | Quelltext und Textformatierung im Inspector erfordern Bearbeiten eines kompletten JSON-Dokuments | Klartext direkt, Schrift/Schnitt/Größe/Ausrichtung unter „Textformat“, technische Daten eingeklappt; Tests und Nativ |
| BUG-031 | P1 | Normaler Quelltext aus der Engine wird beim Speichern als JSON interpretiert und abgelehnt | Klartext unverändert speichern; zusätzliche Dokumentmetadaten für Formatfelder. Native Reproduktion und erfolgreicher Wiederholungslauf |

- Frontend: **682 Tests in 153 Dateien erfolgreich**, Typecheck erfolgreich. Gezielte Property-/Projektprüfungen: **37 Tests** einschließlich Klartext mit Anführungszeichen, JSON-artigem Text, Leerstring und Unicode.
- Engine: **1020 erfolgreich, 5 ignoriert**; zusätzlicher Test prüft vollständige Textmetadaten am angefragten Zeitpunkt und Undo. Der erste Testentwurf verwendete die NTSC-Standardbildrate und fragte vor dem tatsächlich gerasterten Keyframe ab; Testzeitbasis auf explizite 30 fps korrigiert, kein zusätzlicher Produktbug daraus abgeleitet.
- Native Prüfumgebung mit neu gebauter Engine: Klartext/Zeilenumbrüche speichern, Schriftgröße leer ohne Mutation ablehnen, gültigen Wert erneut speichern, Undo ohne Feld-Remount. Dekodierfehler im echten WebView durch kontrollierte Query-Cache-Daten erzeugt; neue valide Quelle erholt sich. Dabei wurden keine Projektdateien geändert.
- Aufnahmen bei [1440×960](screenshots/round9-text.png) und [1100×760](screenshots/round9-text-compact.png) betrachtet: Textfeld, aufklappbare Formatierung und scrollbarer Inspector passen. Das kleine Thumbnail links unten ist ausschließlich die QA-Fixture, kein hinzugefügtes Produkt-Control; sie wird im Harness inzwischen wieder entfernt.
- Offene Grenzen: visuelle Darstellung sämtlicher Emoji-/Schriftkombinationen, gemischte Zeichenformatierung in allen Editierfällen, Pfad-/Verlaufseingaben und die komplette native Text-Keyframe-Bedienung bleiben eigene Prüfpunkte. Aus gespeichertem Unicode wird keine vollständige Glyphenfreigabe abgeleitet.


## Prüfrunde 10 — Schnitt, Trim und Kontextwechsel

| ID | Priorität | Bestätigter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-032 | P2 | Verspäteter Schnittfehler und Pending-Markierung erscheinen nach Kompositionswechsel im neuen Kontext | Rückmeldungen an die ursprüngliche Kontextinstanz binden, einschließlich A/B/A; Regression vorher rot |
| BUG-033 | P2 | Ungültige Schnittgeometrie/Bildrate ergibt NaN statt eines abgelehnten Vorschaupunkts | Endliche, positive Geometrie und Zeitbasis prüfen; sieben Regressionen vorher rot |

- Native Engine: zwei Schnitte an 2 s und 3 s, unveränderte Abspielzeit, vollständige Spurzuordnung, dauerhafter Schneidemodus, zwei getrennte Undo-Schritte. Schnittklicks direkt auf 0 s und 5 s verändern die Ebene nicht.
- Anfang und Ende per Tastatur um je 1/30 s kürzen und jeweils Undo zur Ausgangsgrenze: nativ erfolgreich.
- Ein früher Harness-Lauf adressierte bei identischen Ebenennamen die erste statt der rechten Schnitthälfte. Die Prüfung wählt die Zeile jetzt anhand der Engine-ID und Reihenfolge; daraus wird kein Produktfehler abgeleitet.
- Timeline-Bereichssuite: **58 Tests in 17 Dateien erfolgreich**, Typecheck erfolgreich; Korrektur in `23c48ac` gesichert. Weitere Pointer-, Mehrfachauswahl- und Projektwechsel-Fälle bleiben offen.


## Prüfrunde 11 — Navigation ohne Editor-Remount

Die zuvor vorbereitete Persistenzänderung wurde gezielt geprüft und in `02b28a5` gesichert. Im bisherigen committed Aufbau war der Editor die Index-Routenkomponente und wurde beim Wechsel zu Einstellungen ausgehängt. Der neue Host bleibt nach dem ersten Editorbesuch gemountet; unsichtbare Inhalte sind inert und von Tastatur und Headeraktionen getrennt.

- Native Prüfung mit dem tatsächlichen Hash-Router: drei Wechsel zu Desktop-/Systemstatus-Einstellungen und jeweils über „Zum Editor“ zurück. Dieselbe Editor- und Suchfeldinstanz, Suchtext „Title“ und Zoom 2 bleiben erhalten. Verstecktes C verändert kein Werkzeug.
- Zweiter nativer Ablauf: Wiedergabe starten, Einstellungen öffnen, Playback stoppt, Leertaste im versteckten Editor startet es nicht neu, Rückkehr ohne Remount.
- **55 Tests in sechs Dateien** für Editor-Host, Router, Tastatur, Projektmenü, Editor-Shell und Playback sowie Typecheck erfolgreich.
- [Aktuelle Aufnahme nach Rückkehr](screenshots/round11-routes.png) betrachtet: gespeicherte Suche und Zoom sichtbar, Controls ohne Überlagerung.
- Der erste Routen-Harness wartete auf einen nicht vorhandenen CSS-Klassennamen. Korrekt ist `.preferences-page`; kein Produktbug daraus abgeleitet.
- Diese Harness-Variante umgeht den Account-Gate und enthält keinen DesktopProvider. Die Tests bestätigen Routing-/Editorverhalten; reale Anmeldung und Desktop-Updateinstallation werden damit nicht als geprüft ausgegeben.


## Prüfrunde 12 — Account und Reconnect

| ID | Priorität | Befund | Bearbeitung |
|---|---|---|---|
| UX-009 | P2 | Reconnect-Banner überlagert die Befehlssuche; Abmelden zusätzlich zum vorhandenen Accountmenü | Status am bestehenden Account-Control; Tooltip bei Hover/Fokus, lokale Bearbeitung und Befehlssuche erreichbar. Tests + native Darstellungsprüfung |
| BUG-034 | P2 | Abmelden aus dem anfänglichen Verbindungsfehler kann mehrfach starten und Ablehnungen ungesichert lassen | Lokale Sperre, verständlicher Fehler, Retry; Doppelaufruf-Regression vor Korrektur rot |

- **44 Auth-/Backendtests in zwölf Dateien erfolgreich**. Darin: erste Backendprüfung, Reconnect, Tokenrefresh, Profilinitialisierung/-fehler/-retry, Abmelden, Benutzerwechsel mit alter Convex-Sitzung und Erhalt lokaler Eingaben. Services sind dabei kontrolliert gemockt.
- Der zuvor vorbereitete Auth-Gate-Status wurde geprüft und übernommen: Eine bereits verifizierte Sitzung behält den Editor bei Convex-Reconnect; explizites Abmelden und Benutzerwechsel trennen die Oberfläche weiterhin. Profil-Sync remountet den bestehenden Editor bei späterem Sync-Fehler nicht.
- Native WebView-Fixtures: tatsächliches Account-Status-Control mit Testavatar durch Reconnect → Offline → bereit schalten; gleiche Editor-/Buttoninstanz, weiterhin klickbar, keine geometrische Überdeckung der Suche. Separat tatsächliche Abmelden-Komponente mit kontrolliert abgelehntem Callback, blockiertem Doppelversuch und erfolgreichem Retry. Das sind UI-/Callback-Prüfungen und keine echte Clerk-Anmeldung.
- Frische [Account-Aufnahme](screenshots/round12-account.png), [kompakte Aufnahme](screenshots/round12-account-compact.png) und [anfänglicher Verbindungsfehler](screenshots/round12-signout.png) betrachtet. Der „QA“-Avatar gehört nur zum Prüfharness. Keine Controls überlagert.
- Aktueller Gesamtstand: **695 Tests in 155 Dateien erfolgreich**, Typecheck erfolgreich. `2eff83d` sichert die Auth-Korrekturen. Reale Clerk-/Convex-Sitzungen und echte externe Reconnects bleiben offen.


## Prüfrunde 13 — Addons / Text Match Cut

| ID | Priorität | Reproduzierter Befund | Bearbeitung |
|---|---|---|---|
| BUG-035 | P2 | Das native Eingabefeld begrenzt UTF-16-Einheiten; die Validierung zerlegt kombinierte sichtbare Zeichen. Emojis bzw. kombinierte Zeichen werden zu früh abgeschnitten/abgewiesen | Wahrnehmbare Unicode-Zeichen zählen und vollständig begrenzen; drei Regressionen vorher rot |

Erster nativer Lauf: Eingabegrenzen und **36 Kombinationen** aus drei Formaten, drei Stilen, Dauer 1/5 s und Tempo 3/12 erfolgreich. Alle drei Markierungsfarben eingesetzt. Maße, Dauer/Bildrate, 7 bis 121 editierbare Ebenen, Frame-Raster, dekodierbares Bild und je ein Undo zurück zur ursprünglichen Komposition geprüft. Ergänzter nativer Lauf: alle 36 Kombinationen erneut erfolgreich, jetzt zusätzlich ohne Szenenlücken/-überlappungen sowie mit sichtbaren dunklen Textpixeln am ersten/letzten Frame. Unicode-Grenzen für Emoji, kombinierte Akzente und Familien-ZWJ-Sequenzen nativ geprüft.


- **29 Addon-Tests in vier Dateien** und Typecheck erfolgreich; Unicode-Fix in `a487b13` gesichert. Die Eingabe erhält ganze Grapheme; Zähler und Validierung verwenden dieselbe Grenze.
- Native Vorschau: abspielen, tatsächlichen Textwechsel erkennen, pausieren, Escape schließen und Fokus auf den Addon-Auslöser zurückgeben; Projekt bleibt unverändert.
- Der erste zusätzliche Pixeltest schlug bei 64 px aufgrund des Dunkelheitsschwellwerts fehl. Eine unabhängige 640-px-Aufnahme zeigte korrekt gerenderten Text; der geeignete 320-px-Prüflauf bestand anschließend alle 36 Varianten. Kein zusätzlicher Renderbug daraus behauptet.
- [Aktueller Dialog](screenshots/round13-addon.png), [kompakter Dialog](screenshots/round13-addon-compact.png) und [erzeugte Komposition](screenshots/round13-generated.png) betrachtet. Zähler, Dropdowns und Aktion erreichbar; kompakter Dialog scrollbar. Die erzeugte Komposition enthält editierbare Text-/Markierungsebenen.
- Nicht als geprüft ausgegeben: sämtliche exotischen Glyphen-/Schriftkombinationen oder jede mögliche Texteingabe. Mehrzeilige Eingaben werden vom Tool als einzelne Phrase bewusst abgelehnt; dies ist im Schema getestet.


## Prüfrunde 14 — Native Menübefehle und Befehlsfolge

| ID | Priorität | Reproduzierter Befund | Bearbeitung |
|---|---|---|---|
| BUG-036 | P1 | Nativer Undo aus Einstellungen verändert den versteckten Editor, kehrt aber nicht zu ihm zurück | Nur sichtbaren Editor am nativen Dispatcher anmelden; native Reproduktion und Regression vor Korrektur rot |
| BUG-037 | P1 | Mehrere native Befehle vor Anmeldung des Editors überschreiben einander | FIFO statt eines einzelnen Pending-Slots; Regression vorher rot |

- Beide Regressionen vor Korrektur rot. Zusätzlicher Hook-Test bestätigt, dass der native Empfänger während eines laufenden Edits angemeldet bleibt und Undo danach ausgeführt wird.
- Die zuvor vorbereitete Editor-Befehlsqueue wurde geprüft und übernommen: Schreibbefehle geordnet ausführen, nur benachbarte ersetzbare Seeks/Selektionen derselben Komposition zusammenfassen, nach Fehler weiterarbeiten. Projektwechsel-/Dateidialogschutz verwendet weiterhin den aktuellen Snapshot. Speichern verwirft unveränderte Vorschau-Buffers nicht.
- Native Wiederholung: drei Router-Abläufe erfolgreich, einschließlich Undo aus Einstellungen → sichtbarer Editor → Redo mit wiederhergestellter Ebene. [Aktuelle Aufnahme](screenshots/round14-native-route.png) betrachtet.
- **702 Tests in 155 Dateien** und Typecheck erfolgreich; Implementierung in `b71c6d3` gesichert. **36 gezielte Tests in sechs Dateien**, danach zusätzlicher Busy-Empfänger-Test und **25 Tests in drei Dateien** erfolgreich.
- Die nativen Menüereignisse wurden hier ab dem tatsächlichen Desktop-Dispatcher geprüft. Die OS-Menüauswahl, Input-/Popup-Priorität und Dateidrop-Fälle werden separat weitergeprüft.


## Prüfrunde 15 — Native Eingabepriorität, Drops und Quit

| ID | Priorität | Reproduzierter Befund | Bearbeitung |
|---|---|---|---|
| BUG-038 | P1 | XML-Projektdrop wird als Medienimport weitergeleitet | Gemeinsame Projektendungen und Groß-/Kleinschreibung berücksichtigen |
| BUG-039 | P1 | Gemischter Drop mit Projekt-/Mediendatei startet Medienimport | Projekte einzeln öffnen; vor jeglicher Mutation verständlich abweisen |
| BUG-040 | P1 | Nativer Undo kann das Projekt hinter einem Dialog verändern | Popup-/Input-Priorität mit zentraler Tastatursteuerung angleichen |
| BUG-041 | P1 | Quit fährt nach Session-Unmount trotz überholtem Speichern-Hinweis fort | Nach asynchronem Dialog aktuelle Session/Installationssperre erneut prüfen |
| BUG-042 | P2 | Cmd/Strg+Z funktioniert nach Keyboard-Trim nicht, solange der Slider fokussiert ist | Undo/Redo für Slider erlauben; Texteingaben behalten native Text-History |

| UX-010 | P2 | Ein fokussierter Tooltip verbraucht Escape, der umgebende Dialog bleibt offen | Dieselbe Schließen-Aktion wie am sichtbaren Dialogbutton verwenden; deaktivierte Schließen-Controls respektieren. Native Reproduktion und UI-Regression vorher rot |

| BUG-043 | P2 | Bereits eingereihte native Events dispatchen nach dem Unmount weiter | Disposed-Guard für Aktionen, Drops und Close; Regression vorher rot |

- **718/718 Frontendtests in 157 Dateien**, Typecheck und Produktionsbuild erfolgreich. Bundlegrößenwarnung bleibt offen. **35 gezielte Tests** für native Aktionen, Shortcuts und Tooltip-/Dialogverhalten erfolgreich.
- Tauri-Library: **50 erfolgreich, 5 ignoriert**. Nativer Prüfharness mit aktuellem Rust-Code neu gebaut; er kann jetzt das tatsächliche Menü und den Prozess-Plugin verwenden. Hintergrunddrosselung ist ausschließlich für dessen nativen QA-Modus deaktiviert.
- Tatsächliches macOS-Menü: Rückgängig entfernt die Textebene, Wiederholen stellt sie wieder her; Engine-Snapshot bestätigt beide Zustände. Zusätzlich echtes Tauri-IPC: Undo hinter Addon-Dialog ohne Projektmutation, ein Escape schließt den Dialog trotz fokussiertem Tooltip, Keyboard-Trim und Undo bei fokussiertem Slider erfolgreich.
- Physischer Drop einer eigenen XML-Kopie mit Leerzeichen/Umlaut: Dirty-Prompt abbrechen erhält Projekt und Pfad; erneut droppen und Verwerfen öffnet die Kopie. Physischer PNG-Drop importiert genau eine Medienebene. Gemischte und ungültige Drops sowie Großschreibung der Endung sind im Hook-Test geprüft, nicht zusätzlich per Finder-Multiselektion.
- Echter Fensterschließen-Aufruf zeigt den Speichern-/Verwerfen-/Abbrechen-Dialog; Abbrechen erhält beide Ebenen. Anschließend „L8 Editor beenden“ über das OS-Menü und Verwerfen beendet den eigenen QA-Prozess. Nur temporäre Testdateien und die eigene Engine-Sitzung verwendet; Präferenzen und letzte Projekte vor dem Beenden wiederhergestellt.
- Frische Aufnahmen [nach Medienimport](screenshots/round15-native-import.png) und [nativer Quit-Prompt](screenshots/round15-native-quit.png) betrachtet: keine überlagerten Controls, Dialog vollständig sichtbar.
- Zwei frühe physische Drag-Versuche wurden vom Automationswerkzeug vor Ausführung abgewiesen (Timeout bzw. nicht adressierbares Pointerziel). Frisch ermittelte Bounds und explizit fokussierte, nicht überlappende QA-Fenster lieferten anschließend die tatsächlichen Drops; daraus wird kein Produktfehler behauptet.

## Prüfrunde 16 — Beenden ohne aktive Anmeldung

- [x] BUG-044 / P1: `AuthProvider` hängt bei fehlender/abgemeldeter Sitzung seine Kinder einschließlich `DesktopProvider` aus. Damit fehlt der einzige native Quit-/Close-Empfänger, während Rust normales OS-Quit pauschal verhindert. Lebenszyklus außerhalb des Auth-Gates absichern und mit Regression sowie nativer Sitzung ohne DesktopProvider überprüfen.


- Fix `9508f4b`: dauerhafter NativeShellProvider außerhalb des Auth-Gates; DesktopProvider registriert nur seine aktuellen Update-Controls. Abgemeldet werden Datei-/Undo-/Updateaktionen nicht eingereiht. Native Abonnements bleiben bei Sitzungswechsel einmalig bestehen; Installationssperre wird aktualisiert.
- **721/721 Frontendtests in 157 Dateien**, Typecheck und Produktionsbuild erfolgreich; **67 Auth-/Desktoptests in 16 Dateien** separat erfolgreich. Drei neue Regressionen prüfen Close ohne Session, Abmelden und aktuelle Installations-/Update-Controls. Diese Runde beruht auf Codebefund plus neuen Regressionen; es wird kein vorher roter Integrationstest behauptet.
- Native Engine-Sitzung: vorhandene zwei Desktop-Abläufe erneut erfolgreich; anschließend tatsächlichen DesktopProvider aushängen und AuthShell zeigen. Undo über native IPC verändert die Ebene nicht. Echtes Window-Close zeigt Dirty-Prompt; Abbrechen erhält die Textebene laut Engine-Snapshot, erneutes Close + Verwerfen beendet den QA-Prozess. Präferenzen vorher wiederhergestellt. Dies ist eine kontrollierte abgemeldete UI-Fixture, kein echter Clerk-Logout.
- [AuthShell ohne Desktop-Sitzung](screenshots/round16-signedout.png) und [Schließen-Dialog](screenshots/round16-signedout-close.png) betrachtet; Inhalte und Dialog vollständig sichtbar. Der erste Start dieser Runde traf den nach Unterbrechung beendeten Vite-Server, nicht einen bestätigten Produktfehler; nach Serverstart erfolgreicher nativer Lauf.


## Prüfrunde 17 — Verspätete native Fehler und StrictMode

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-045 | P2 | Ein fehlgeschlagener Quit-/Save-Prompt öffnet nach dem Unmount noch ein natives Fehlerfenster | Fehler nur für die weiterhin lebende native Hülle melden; neue Regression vor Korrektur rot |

- Ergänzende Fälle: Installationssperre beginnt während des Quit-Prompts; dessen erfolgreiche Antwort beendet die App nicht. StrictMode mit einem verspätet gelieferten Callback der verworfenen Hülle dispatcht den Befehl genau einmal und räumt alte Subscriptions auf.
- Bereichstests für Desktop und Editor-Shortcuts sowie Typecheck erfolgreich. Diese asynchronen Fehler-/StrictMode-Fälle sind kontrollierte Regressionen, keine zusätzlich provozierten OS-Fehler.


## Prüfrunde 18 — Kompositionsformate und numerische Grenzen

- **21 native Abläufe erfolgreich**: zwölf ungültige Eingaben (leerer/blanker Name, leere/zu kleine/zu große/gebrochene Abmessungen, leere/Null/zu große FPS, Null/negative/subframe Dauer) verändern den vollständigen Engine-Kompositionssnapshot nicht.
- Alle sechs vorhandenen Formatpresets über das tatsächliche Dropdown auswählen und übernehmen; korrekte Maße und Rückkehr zu 640×360 durch je einen Undo-Schritt bestätigt.
- Exakte 24000/1001, 30000/1001 und 60 fps über das Formular setzen, anschließend nur den Namen ändern. Die Engine-Bildrate bleibt innerhalb 1e-10 unverändert; beide Schritte einzeln rückgängig.
- **22 Kompositionstests in fünf Dateien erfolgreich**. Keine neue Produktkorrektur aus dieser Runde erforderlich. Die erste Harness-Auswertung verwendete versehentlich `checks` statt `results`; alle 21 Einzelprüfungen liefen bereits erfolgreich, aber erst der korrigierte zweite Lauf wird als erfolgreicher Gesamtlauf gezählt.
- [Frische Aufnahme nach Undo](screenshots/round18-composition.png) betrachtet: ursprüngliche Werte wieder sichtbar, Controls vollständig erreichbar. Präferenzen vor Screenshot-Halt wiederhergestellt; eigene QA-Instanz anschließend beendet.
- Gültige Extremgrößen bis 30.000 px, jede FPS-/Dauerkombination sowie alle Anlege-/Abbruchfälle bleiben gesondert offen. Daraus wird keine pauschale Kompositionsfreigabe abgeleitet.


## Prüfrunde 19 — Projektübersicht und leere Historie

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| UX-011 | P2 | Leere Historie zeigt zwei sichtbare Projekt-Öffnen-Aktionen im selben Dialog | Zusätzlichen Leerzustand-Button entfernen, Footer beibehalten; Regression vorher rot |

- **21 Tests in vier Dateien** für Übersicht, History/Storage und Dirty-Projektwechsel sowie Typecheck erfolgreich. History prüft fehlerhafte Daten, maximale Anzahl, Duplikate, Windows-/Unix-Namen und Storage-Quota/-Recovery.
- Fünf native Abläufe: Übersicht dreimal öffnen/mit Escape schließen, Suchfokus und Rückgabe an den Auslöser, gleicher Editor; Kompositionen nach Name filtern/keine Treffer/öffnen; eigene fehlende zuletzt verwendete Datei meldet Fehler ohne Projektverlust und ohne hängende Sperre; Kompositionserstellung abbrechen ohne Mutation; Neues Projekt erzeugt genau eine Hauptkomposition (1920×1080).
- Zusätzlich native leere Historie mit genau einer Öffnen-Aktion. [1440×960](screenshots/round19-overview.png) und [1100×760](screenshots/round19-overview-compact.png) betrachtet: Dialog passt, Footer-/Schließen-Aktionen erreichbar, keine Überlagerung.
- Frühere Harness-Versuche prüften Fokusrückgabe vor Radix-CloseAutoFocus bzw. Projektkarten vor dem Tab-Commit. Explizit auf den finalen Fokus und die zurückgesetzte Projekt-Suchansicht warten; kein zusätzlicher Produktfehler daraus behauptet. Letzter vollständiger Lauf erfolgreich, Präferenzen/History vor Halt wiederhergestellt, eigene Instanz anschließend beendet.


## Prüfrunde 20 — Fehlerhafte Dateien und atomarer Medienimport

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-046 | P1 | Desktop-Adapter verwirft die Fehlerliste eines Medienimports; ungültige Dateien scheinen ohne Rückmeldung zu importieren | Importfehler an die Oberfläche weitergeben, auf drei Details begrenzen; Rust-Regression vorher rot |
| BUG-047 | P2 | Import plus Hinzufügen zur Komposition erzeugt mehrere Undo-Schritte; Medium bleibt nach einmal Undo übrig | Vorhandene History-Gruppierung für synchronen Import und Hintergrund-Apply verwenden; Regression vorher rot |

- Fix `49b4d14`. **53 Tauri-Tests erfolgreich, 5 ignoriert**; drei zusätzliche Adapterfälle prüfen ungültiges Medium, Teilimport/Undo und begrenzte Fehlerdetails. **1020 Engine-Tests erfolgreich, 5 ignoriert**. Ergänzte Sync-/Background-Undo-/Redo-Assertions danach nochmals mit beiden gezielten Engine-Tests erfolgreich. **725 Frontendtests in 157 Dateien** erfolgreich; Typecheck zuvor nach der Übersichtskorrektur erfolgreich. Rustfmt für den Desktop-Adapter und JS-Syntaxcheck erfolgreich.
- **Neun native Abläufe erfolgreich**: kaputte JSON-Datei, binäre Projektdatei, tatsächlich nicht lesbare Datei (Modus 000), fehlendes Projekt, nicht beschreibbarer Zielpfad, nicht unterstütztes Medium, kaputtes PNG, fehlendes PNG sowie Teilimport aus gültigem PNG und fehlender Datei.
- Fehlerfälle erhalten Pfad, Dirty-Zustand, Komposition und Projektitems. Teilimport zeigt Fehler und behält genau ein gültiges Medium samt Ebene; ein Undo entfernt beide. Erneuter Teilimport funktioniert danach weiterhin.
- [Fehlermeldung bei 1440×960](screenshots/round20-import-error.png) und [1100×760](screenshots/round20-import-error-compact.png) betrachtet: keine überlagerten Controls. Die technischen Pfad-/OS-Details sind noch unnötig prominent und werden als UX-012 weiterbearbeitet.
- Frühere Harness-Läufe warteten auf einen Dateinamen, den die binäre Projektfehlermeldung nicht enthält, auf einen noch gesperrten Undo-Button bzw. prüften die alte Fehlermeldung während deren Exit-Animation. Korrekte fachliche Fehlermeldung, freigegebenes Control und vollständiges Unmount abwarten; letzter vollständiger Lauf erfolgreich. Ein zwischenzeitlicher Test gab dem Alias `file.importMultiple` einen von dessen Schema nicht akzeptierten `addToComp`-Parameter; keine zusätzliche Produktkorrektur daraus abgeleitet.
- Ausschließlich eigene temporäre Dateien verwendet, History/Previewpräferenzen wiederhergestellt und QA-Instanz beendet. Gültige vorhandene Dateien werden durch diese Fehlerprüfungen nicht überschrieben.


## Prüfrunde 21 — Verständliche Dateifehler mit Details

| ID | Priorität | Befund | Korrektur / Nachweis |
|---|---|---|---|
| UX-012 | P2 | Technische Pfade und OS-Fehler dominieren den Banner; rohe englische Lesefehler sind schwer verständlich | Kurze Datei-/Importmeldung; Originalursache unter „Details“. Konkrete Validierungen bleiben direkt sichtbar |

- Fix `e439ca5`: vorhandene MotionDisclosure mit gemeinsamem Button verwenden; Fehlerdetails sind zunächst nicht gerendert, eingeklappt für Tastatur und Assistenztechnik verborgen. Aufklappen bleibt möglich, lange Angaben umbrechen und scrollen.
- **731 Frontendtests in 158 Dateien**, Typecheck erfolgreich. Sechs neue Notice-Fälle prüfen Importdetails, vier Dateifehler und direkte Validierungsrückmeldung; Editor-Shell zusätzlich geprüft.
- Alle neun nativen Dateiabläufe aus Runde 20 wiederholt: verständliche Zusammenfassung, zugängliche Originaldetails, unveränderter Zustand bei Fehlern, erfolgreicher Teilimport und atomarer Undo. Details anschließend wieder einklappen. [Zusammenfassung](screenshots/round21-error-summary.png) und [Details bei 1100×760](screenshots/round21-error-details-compact.png) betrachtet; Details zusätzlich über tatsächliches macOS-Accessibility-Control geöffnet. Keine Überlagerung, Bedienung erreichbar.
- Präferenzen vor Screenshot-Halt wiederhergestellt; eigene QA-Instanz beendet. Der Harness wartet inzwischen auf React-Commit und auf das Unmount einer schließenden Fehlermeldung, statt deren Exit-Animation als neuen Fehler zu werten.


## Prüfrunde 22 — Bibliotheksvorlagen und Kontextwechsel

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-048 | P2 | Erfolgs-/Fehlerfeedback erscheint nach A → B → A erneut; verspätete Antworten werden dem neuen Besuch zugeordnet | Kontextinstanz statt wiederverwendeter ID-Zeichenkette; drei Regressionen vorher rot |

- Fix `4fb425d`: Meldungen an die konkrete Ebenen-/Kompositionsinstanz binden. Tatsächlich erfolgreiche Anwendungen bleiben im globalen Verlauf, verspätete lokale Rückmeldungen bleiben verborgen.
- **34 Bereichstests in sechs Dateien** und Typecheck erfolgreich. Neue Fälle: bereits fertiges Feedback nach A/B/A, verspäteter Erfolg/False nach A/B/A, verspätete Ablehnung nach Kompositionswechsel.
- Native UI: **alle 68 eingebauten Bibliotheksvorlagen** einzeln über ID suchen, auswählen und anwenden. Jede verändert Eigenschaften, liefert ein dekodierbares gerendertes PNG bei 2 s und lässt sich mit genau einem Undo vollständig auf den vorherigen Property-Baum zurücksetzen. Kein vollständiger visueller Qualitätsnachweis jeder Zeitposition daraus abgeleitet; die Engine-Suite prüft zusätzlich Übergangsdeckung, Preset-Ausdrücke und Wirkung der Kategorien.
- Weitere native Abläufe: Favorit setzen/filtern/entfernen; Suche ohne Treffer und Filterreset; Kategorie enthält nur passende Einträge ohne Mutation; A/B/A blendet die alte Meldung aus; gesperrte Ebene deaktiviert Anwenden und bleibt unverändert. Insgesamt **71 native Abläufe erfolgreich**.
- [Frische Bibliotheksaufnahme](screenshots/round22-library.png) betrachtet: Suche, Filter, Details und Anwenden ohne Überlagerung. Zwei übereinanderliegende Texte sind nur die QA-Fixture für den Kontextwechsel. Präferenzen/Verlauf wiederhergestellt, eigene Instanz beendet.


## Prüfrunde 23 — Vollständiger Effektkatalog über die Oberfläche

- **Alle 308 Laufzeiteffekte nativ erfolgreich**: Effekt nach ID in der echten Bibliothek suchen, wählen, anwenden, Änderung des Property-Baums bestätigen, gerendertes PNG bei 2 s dekodieren, durch genau einen Undo den ursprünglichen Baum wiederherstellen.
- Hinzu kommen die drei Bibliotheksabläufe für Favoriten/Kategorie/Leerzustand, A/B/A und gesperrte Ziele. Insgesamt **311 native Abläufe erfolgreich**. Keine zusätzliche Produktkorrektur nötig.
- Dieser Nachweis betrifft Standardparameter auf einer Textebene und dekodierbare Ausgabe; er ersetzt nicht die Effekt-Unit-Tests für mathematische Wirkung oder sämtliche möglichen Parameter-/Quellkombinationen. Die zuvor ausgeführte Effekt-Crate-Suite umfasst 542 erfolgreiche Tests und einen ignorierten Test.
- [Frische Effektaufnahme](screenshots/round23-effects.png) betrachtet: Details und Anwenden erreichbar, keine Überlagerung. QA-Texte überlappen bewusst für die Kontextwechsel-Fixture. Einstellungen/Verlauf vor dem Halt wiederhergestellt, eigene Instanz beendet.
- Der erste verdeckte Harness-Start blieb im Motion-Übergang des Welcome-Zustands hängen. Wiederholung mit dem vorhandenen nativen QA-Modus (Hintergrunddrosselung ausschließlich im Prüfharness deaktiviert) besteht vollständig. Daraus wird kein gesonderter Produktfehler behauptet.


## Prüfrunde 24 — Pixelgleiche Rückkehr nach jedem Effekt-Undo

- Screenshot aus Runde 23 zeigte eine schwarze Viewerfläche; eine spätere unbestätigte Aufnahme sogar das komplette Fenster schwarz. Als Verdacht untersucht, kein Produktfehler daraus behauptet.
- Ergänzter nativer Lauf erneut **308 Effekte + drei Bibliotheksabläufe erfolgreich**: Nach jedem Undo ist das PNG bei 0 s und 160 px exakt identisch zum Ausgangsbild. Zusätzlich nach jedem Undo tatsächliche RGBA-Canvas auslesen; sichtbare Textpixel vorhanden. Damit ist die Wiederherstellung nicht nur im Property-Baum, sondern auch in gerenderten Pixeln bestätigt.
- Explizites Fokussieren des eigenen QA-Fensters vor der Aufnahme liefert wieder die korrekte Textebene. [Frische fokussierte Aufnahme](screenshots/round24-effects-focused.png). Der Verdacht war anhand der geprüften Canvas-/Enginepixel und der erneuten Aufnahme nicht bestätigt; künftig vor visuellen Aufnahmen explizit fokussieren und verdächtige Capture-Zustände unabhängig prüfen.
- Präferenzen/Verlauf wiederhergestellt und eigene Instanz beendet. Zusätzlicher Pixelpfad im bestehenden QA-Harness über `pixels` aktivierbar; keine Produktionsänderung aus dieser Runde.


## Prüfrunden 25–28 — Videotracking, Start und verspätete Werkzeugwahl

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-049 | P2 | Alte Tracking-Ergebnisse werden nach Zeit A → B → A erneut akzeptiert | Kontextinstanz statt wiederverwendetem String; beide neuen Regressionen vorher rot |
| BUG-050 | P1 | Bereits geladene Arbeitsfläche wartet auf die Exit-Animation des Welcome-Bildschirms und kann bei ausbleibenden Frames verborgen bleiben | Arbeitsfläche ohne Exit-Abhängigkeit mounten; Regression mit vor Motion-Import stillgelegtem RAF vorher rot |
| BUG-051 | P2 | Tracking springt ungefragt zum letzten analysierten Frame und verändert damit den Arbeitskontext | Abspielkopf im atomaren Batch auf die Ausgangsposition zurücksetzen; Auswahl/Abschluss konsistent |
| BUG-052 | P1 | Werkzeugwahl wird erst am Ende der Menüanimation ausgeführt und kann nach schneller Analyse den alten Trackingmodus wieder aktivieren | Werkzeug sofort wählen, nur Fokusrückgabe nach Schließen; neue synchrone Regression vorher rot |

- Korrekturen in `b08cbf4`, `0d00f5a` und dem anschließenden Werkzeugmenü-Fix. Kontext-/Tracking-/Startupbereich: **39 Tests in sechs Dateien** erfolgreich; Menü/Canvas anschließend **21 Tests in zwei Dateien**, Typecheck nach dem Menü-Fix erneut erfolgreich. Letzter Gesamtlauf vor dem Menü-Fix: **738 Tests in 160 Dateien** erfolgreich; wird nicht als nachträglicher Gesamtstand ausgegeben.
- Eigene MP4-Fixture aus FFmpeg-Testbild (320×180, 10 fps, 2 s) importieren und eine Textebene als Ziel wählen. Punktwahl: leere, 7 und 257 px Suchgröße blockiert; Abbrechen verändert die Zieleigenschaften nicht.
- Tatsächliche Videoanalyse **dreimal vollständig hintereinander**: je 60 Positions-Keyframes, korrekte Zielauswahl, ursprünglicher Abspielkopf erhalten; genau ein Undo stellt den vorherigen Property-Baum wieder her, Redo die Keyframes. Auswahlwerkzeug bleibt auch nach Redo aktiv. Vier native Gesamtprüfungen einschließlich Validierung/Abbruch erfolgreich.
- [Frische Aufnahme des abgeschlossenen Trackings](screenshots/round28-tracking-complete.png) betrachtet: Auswahlwerkzeug, Bild und Keyframes sichtbar, keine Überlagerung. Die Textebene liegt in der Fixture unter dem Video und erscheint daher als Auswahlrahmen. Präferenzen/Verlauf wiederhergestellt, eigene Instanz beendet.
- Ein erster Startup-Test unterband RAF erst nach Motion-Import und reproduzierte die Abhängigkeit deshalb nicht. Korrekte Testanordnung setzt den stillgelegten Scheduler vor dem Import; vorher rot, nach Entkopplung grün. Frühere native Starts/Abschlüsse werden nicht nachträglich als bestanden gezählt.
- Frühere Metadatenabfrage `track.list` war ein Harness-Fehler; korrekt ist `track.status`. Eine kurzzeitig untersuchte Ausnahme für „Analyse am erwarteten Ende“ reicht bei früh beendetem Tracking nicht aus und wurde entfernt. Die endgültige Lösung erhält den Arbeitsabspielkopf und den Kontextschutz. Temporäre Diagnoseevents vollständig entfernt.
- Noch gesondert offen: tatsächliches UI-Abbrechen einer laufenden Analyse (aktuell ist der Formular-Abbruch während Busy deaktiviert), verschiedene schwache/verschwindende Merkmale und lange Videodateien. Es wird keine vollständige Tracking-Freigabe aus der kurzen Fixture abgeleitet.


## Prüfrunden 29–31 — Alle Exportformate und sichtbare Rückmeldungen

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-053 | P2 | AIFF-Vorschau nennt `.aiff`, native Ausgabe verwendet `.aif` | Vorschau an tatsächliche Ausgabe angepasst; Regression vorher rot |
| BUG-054 | P2 | Ein Backslash in einem POSIX-Ordnernamen schaltet die gesamte Pfadvorschau auf Windows-Trenner um | Absolute POSIX-Pfade beibehalten; Regression vorher rot |
| UX-013 | P2 | Exportfehler/Fortschritt liegen nach vielen Formaten/Optionen unterhalb des sichtbaren Bereichs; rohe englische Quelle-Fehlermeldung erscheint zusätzlich hinter dem Dialog | Rückmeldungen im angehefteten Exportfooter, kurze Zusammenfassung plus Details, globalen Doppelbanner bei eigenem Dialog ausblenden |

- **22 native Prüfungen** im letzten vollständigen Lauf erfolgreich: alle 14 Formate einzeln, alle 14 zusammen, andere Komposition, Unicode, eigener POSIX-Ordner mit literalem Backslash, Validierung ohne Job, Auflösung/Bildrate/Zeitbereich und Mono-Audio. Vorschau und native tatsächliche Ausgabepfade für jeden Export exakt verglichen.
- 42 erzeugte Dateien unabhängig mit FFprobe geprüft. Video-/Bildausgaben aus dem Einzelformatlauf zusätzlich vollständig per FFmpeg dekodiert und auf sichtbare Pixel geprüft. Halbe Auflösung/20 fps/0,1–0,2 s liefern 64×36, zwei Frames, 0,1 s; Audio 96 kHz/Mono bestätigt. Keine Aussage über jede mögliche Kombination von Encoderparametern daraus abgeleitet.
- Importierte MP4-Quelle als Exportziel wählen: Engine verweigert das Überschreiben, kein aktiver Renderjob; SHA256 vor/nach dem abschließenden Lauf identisch. Wiederholungen schreiben ausschließlich eigene temporäre Ausgaben.
- **746 Tests in 160 Dateien**, Typecheck und Produktionsbuild erfolgreich. Zwei neue Pfadregressionen, zwei verständliche Fehlerfälle, sichtbarer Footerfehler statt altem Erfolg und schnelle Optionsänderungen geprüft. Der Test für schnelle Optionsänderungen bestand bereits vor einer erwogenen Änderung; daraus wird kein zusätzlicher Bug behauptet und die unnötige Produktionsänderung wurde verworfen.
- [1440×960](screenshots/round31-export-source-protection.png) und [1100×760](screenshots/round31-export-compact.png) frisch fokussiert aufgenommen und betrachtet: Zusammenfassung und Exportaktion sichtbar, kein Doppelbanner. Präferenzen/History wiederhergestellt und eigene Instanz beendet.
- Frühere Harness-Versuche betrachteten `disabled` direkt auf einem Input statt den geerbten Fieldset-Zustand (`:disabled`) und zählten den verborgenen Disclosure-Pfeil zum Buttonnamen. Harness korrigiert; daraus keine Produktfehler abgeleitet.


## Prüfrunde 32 — Projektidentität bei wiederverwendeten IDs

| ID | Priorität | Reproduzierter Befund | Ziel / Status |
|---|---|---|---|
| BUG-055 | P1 | Zwei echte Projektdateien besitzen dieselbe Kompositions-ID. Nach Öffnen der zweiten Datei bleibt die alte Projektsuche bestehen und verbirgt deren Inhalt. Viewer-/Exportzustände sind ebenfalls nur an die wiederverwendete ID gebunden | Kontextgeneration nach erfolgreichem Öffnen/Neu/Demo/Revert; Suche, Viewer und Exportdialog neu aufbauen. Native Reproduktion und UI-Regression vorher rot, danach grün |

- **Fünf native Abläufe** mit neu gebauter Desktop-Fixture erfolgreich: Projektwechsel trotz identischer Kompositions-ID, Speichern/Save As ohne lokalen Zustandsverlust, fehlgeschlagenes Öffnen ohne Zustandsverlust, erneutes Öffnen desselben Pfads sowie verschachtelte Ordner/Suche/Enter/Doppelklick. Eigene JSON-Projektdateien angelegt; keine Nutzerdateien verändert.
- **55 Frontendtests in sechs Dateien**, Typecheck, **54 Tauri-Tests erfolgreich, fünf ignoriert**; nativer QA-Build erfolgreich. Projekt-Kontexttests umfassen alle vier Wechselbefehle, Abbruch, Fehler, normale Edits/Saves sowie Vorschaufehler nach erfolgreichem Öffnen.
- IPC gibt den Erfolg des eigentlichen Befehls getrennt von einem nachfolgenden Renderfehler zurück. Ein erfolgreicher Wechsel verwirft auch dann alte Entwürfe und alte Pixel. Neue Rust- und Frontendregression hierzu vorher rot; Renderfehler kontrolliert im Test provoziert, kein zusätzlich behaupteter nativer UI-Ausfall.
- [Neues Projekt mit gleichen IDs](screenshots/round32-project-context.png) und [Ordnerprojekt nach Suche](screenshots/round32-project-folders.png) betrachtet: neue Inhalte sichtbar, Suche leer, kein altes Raster oder Exportname. Einstellungen/Verlauf vor Halt wiederhergestellt, eigene Instanzen beendet.


## Prüfrunde 33 — Wiedergabe, Auflösungen und Fehlererholung

| ID | Priorität | Reproduzierter Befund | Ziel / Status |
|---|---|---|---|
| BUG-056 | P2 | „Vorschaubereich zu lang“ bleibt nach Verkürzen der Komposition stehen, obwohl der Fehler behoben ist; ebenfalls bei neuem Quellkontext | Veraltete Wiedergabefehler beim Invalidieren der Quelle löschen; Unit-Test vorher rot, abschließender nativer Ablauf grün |

- **19 native Prüfungen erfolgreich**: alle sechs Auflösungen mit tatsächlichen Maßen/Pixeln (Custom 1 und 40), echte Schleife, Nicht-Schleife bis letztem Frame, fünf Shortcuts/Escape, Input-/Popup-Isolation, sofortiger Start/Stopp/Retry, reale Arbeitsbereichsgrenzen und vier Bereichs-/zwei Startoptionen.
- Zu lange Komposition (2001 s × 10 fps) erzeugt bewusst den begrenzten Vorbereitungsfehler. Über das tatsächliche Formular auf 0,6 s verkürzen; veraltete Meldung verschwindet und neuer Start/Stopp gelingt. Der Harness wartet auf React-Commit und das Entfernen der Meldung; ein erster Gegenlauf prüfte das Entfernen zu früh und wird nicht als bestanden gezählt.
- **75 Bereichstests in elf Dateien**, Typecheck erfolgreich. Cache nach Save ausdrücklich ergänzt; Fehlerbereinigung nach Quellrevision vor der Korrektur rot. Bestehende Bereichstests prüfen Hintergrundereignisse, Displayverzögerungen, Paket-/Referenzfehler, Speicherauslagerung, Cancellation, Fehlererholung und Ressourcenfreigabe. Kein reales Windows-/Linux-Hintergrundverhalten daraus abgeleitet.
- [Vorschauoptionen bei 1100×760](screenshots/round33-playback-options-compact.png) und [erholte Vorschau](screenshots/round33-playback-recovered.png) betrachtet: Popup passt, kein alter Fehler, Controls erreichbar. Große Schrift ist die bewusst kleine 128×72-Fixture mit 60-px-Text. Alle fünf vollständigen Shortcut-Präferenzen und ursprüngliche aktuelle Auswahl sowie Verlauf vor Halt wiederhergestellt; eigene Instanz beendet.


## Prüfrunde 34 — Timeline-Auswahl, Filter und Beziehungen

- UX-014: „Schalter / Modi“ ist zweimal gleichzeitig sichtbar (Icon oben und Button im Footer). Einen Einstieg behalten.
- UX-015: Sind alle Ebenen durch den Shy-Filter verborgen, behauptet die Timeline „Noch keine Ebenen“, obwohl welche existieren. Den aktiven Filter als Ursache nennen.
- UX-016: Parent-Dropdown bietet Nachfahren an und ermöglicht damit die Auswahl zyklischer Beziehungen, die erst die Engine abweist. Ungültige Nachfahren gar nicht anbieten; „Keine“ und gültige Eltern beibehalten.
- Zu prüfen: Einzel-/Mehrfach-/Bereichsauswahl, alle Schalter/Modi, Parent und Entfernung, Zoom, Zeitnavigation, Trimmen/Schnitt/Undo-Redo sowie tatsächliche Pointergesten.

- UX-014/015/016 in `39d40e9` korrigiert. Alle drei neuen UI-Regressionen vorher rot; danach **64 Timeline-Tests in 18 Dateien** erfolgreich. Typecheck, anschließend **763 Gesamttests in 162 Dateien** erfolgreich.
- **28 native Abläufe erfolgreich**: Auswahl, Unicode-/Leersuche, elf Textschalter, echter WAV-Audioschalter, Mehrfachsichtbarkeit/Alt-Solo, Shy-Leerzustand, Parent setzen/entfernen/ungültige Optionen ausschließen, acht Füllmethoden, Zoom-/Tabgrenzen, Zeitnavigation und Keyboard-Clipbewegung samt Undo/Redo.
- Arbeitsbereichs-Ende enthält den angeklickten Frame. Der erste Harness erwartete fälschlich einen exklusiven Rand genau am CTI; auf CTI plus eine Frame-Dauer korrigiert. Kein Produktbug daraus abgeleitet.
- Tatsächliche Mausgesten zusätzlich: Verschieben, Skalieren und Drehen mit nachgelesenen Enginewerten und einzelnem Undo; Hand-Pan/Einpassen, Marquee über zwei von drei Texten sowie Rechteck/Ellipse erzeugen und rückgängig. Text im Canvas per echtem Unicode-Input und Cmd+Enter speichern; leeren Text blockieren und mit Escape verwerfen.
- [Timeline](screenshots/round34-timeline.png), [1100×760](screenshots/round34-timeline-compact.png), [Verschieben](screenshots/round34-viewer-moved.png), [Drehen](screenshots/round34-viewer-rotated.png) und [Ellipse](screenshots/round34-ellipse.png) betrachtet. Footer ohne doppelte Modi-Aktion; Controls passen. Eigene Instanz nach Wiederherstellung beendet.

## Prüfrunde 35 — Unabhängige Viewerpixel und native Pointer-Randfälle

- Verdächtige Aufnahmen nach einem fehlgeschlagenen nativen AX-Select auf dem benutzerdefinierten Werkzeugmenü: Texte scheinen zu fehlen, Framewechsel stellt Darstellung wieder her. Nicht vorschnell als Produktbug gezählt.
- Neuer QA-Pixelvergleich liest tatsächliche Canvaspixel **vor** der Referenzabfrage und vergleicht sie bytegenau mit nativem PNG; zusätzlich Ink pro Textebene. Nach realer Rechteckerstellung und Undo, wiederholten Transformationen/Undo sowie nach erneutem AX-Select-Timeout: alle drei Texte vorhanden und Canvas/PNG exakt gleich. Damit kein bestätigter Daten-/Rendererfehler. Auch einzelne spätere Aufnahmen ohne AX-Select weichen von korrekten Canvas-/PNG-Pixeln ab; der Bildschirm-Capture-Prüfweg bleibt insoweit eingeschränkt, eine eindeutige Ursache ist nicht nachgewiesen. Werkzeugmenü mit echten Pointerklicks bedienen.
- Canvas-Unicode nach Commit ebenfalls pixelidentisch zum PNG, korrekter Engine-Text; Undo und Escape stellen die Ausgangsdaten wieder her.
- Native Trim-Gesten werden noch untersucht; ein als geliefert gemeldeter CLI-Drag allein ist kein fachlicher Erfolgsnachweis.

- BUG-057 (P2): Am Kompositionsende liegt die Mitte des Trimgriffs außerhalb des scrollbaren Zeitbereichs. Echte Mausgeste in der Griffmitte trifft die Arbeitsfläche; nur wenige Pixel daneben trifft sie den Griff. Native `elementFromPoint`-Regression bestätigt den abgeschnittenen Griff vor der Korrektur. Hitflächen nach innen begrenzen und für Ein-Frame-Clips trennen; Gegenprüfung läuft.

- BUG-057 in `71cc39a` korrigiert. **29 vollständige native Prüfungen erfolgreich**, einschließlich aller acht Griffmittelpunkte; zusätzlich Ein-Frame-Fixtures am Kompositionsanfang und -ende jeweils erfolgreich. CSS-Hitflächen bleiben getrennt und innerhalb der Zeitfläche.
- Echte Pointer-Gegenprüfung: Out von 5 auf 4,133333 s; Clip um 13 Frames auf [0,433333; 4,566667] s verschieben; jeweils ein Undo zurück. In über den Kompositionsrand ziehen begrenzt auf [4,966667;5] s, genau ein Frame. Ein-Frame-Clip am Ende links auf 4,1 s erweitern, am Anfang rechts auf 0,9 s erweitern. Native Accessibility-Werte bzw. Enginewerte nach dem Commit bestätigen die Wirkung.
- **82 Bereichstests in 19 Dateien** und Typecheck erfolgreich. Zwei zusätzliche Canvasfälle prüfen Snapping zur Mitte und dessen zeitweiliges Aussetzen mit Alt; vorher bereits funktionierendes Verhalten, kein zusätzlicher Bug behauptet. Letzte Gesamtsuite vor diesen zwei Fällen: 763 Tests/162 Dateien, nicht als neuer Gesamtstand ausgegeben.
- Einige vorherige CLI-Gesten meldeten Lieferung, ohne bereits eine bestätigte Engineänderung zu liefern. Nur obige nachgelesene Ergebnisse werden gezählt. Native Pointer-Diagnose vorübergehend ergänzt und danach entfernt; die dauerhafte Regression prüft den tatsächlichen Browser-Hit-Test. Der erste vollständige Gegenlauf traf außerdem einen zu früh geschlossenen Dropdown-Fokus; Harness wartet jetzt auf dessen tatsächliche Fokusrückgabe.
- [Ein-Frame-Trim](screenshots/round35-single-frame-trim.png), [am Ende erweitert](screenshots/round35-single-frame-expanded.png) und [am Anfang erweitert](screenshots/round35-single-frame-start-expanded.png) betrachtet. Texte außerhalb ihrer Clipzeit sind in diesen Fixtures bewusst unsichtbar. [Kompakte native Ergebnisse](round35-native-results.json) enthalten Pixelvergleiche, bestandene Abläufe und konkrete Pointerzeiten.
- Präferenzen/Verlauf vor jedem Halt wiederhergestellt; sämtliche eigenen Instanzen beendet.


## Prüfrunde 36 — Globale Dateibefehle und offene Eingaben

- Prüfen, ob natives Speichern eine fokussierte, noch nicht übernommene Eigenschaft tatsächlich speichert. Gültige, ungültige, noch laufende und abgelehnte Eingaben; Dateikopie und Projektwechsel getrennt prüfen.

| ID | Priorität | Reproduzierter Befund | Korrektur / Nachweis |
|---|---|---|---|
| BUG-058 | P1 | Natives Speichern meldet Erfolg, während im fokussierten Feld 42 steht und die Datei weiterhin 100 enthält. Cmd+S wird in Eingabefeldern vollständig ignoriert; Canvas-Text stoppt zusätzlich das Tastaturereignis | Offenen Entwurf vor globalen Dateibefehlen erfolgreich übernehmen; gültige Speicher-Shortcuts aus Eingaben erlauben, Dialoge weiterhin isolieren. Inspector, Timeline, Kompositionsformular, Clip-Zeiten und Canvas-Text beteiligt. Native Reproduktion und Regressionen vorher rot |
| BUG-059 | P1 | Ein alter, bereits eingereihter Property-Befehl wird nach erfolgreichem Projektwechsel auf wiederverwendete IDs angewandt | Queue-Einträge an Projektgeneration binden; alte Einträge nach Wechsel ablehnen, nach fehlgeschlagenem Wechsel erhalten. Semantischer Queue-Test vorher rot; kein zusätzlich behaupteter nativer Datenverlust |
| BUG-060 | P2 | Bei A/B/A kann ein verspäteter fehlgeschlagener Property-/Kompositionsauftrag eine veraltete Fehlermeldung in den wieder geöffneten Kontext schreiben. Gleiche Kompositionswerte mit anderer ID setzen einen offenen Entwurf nicht zurück | Kontext pro Besuch/Quelle unterscheiden; Kompositions-ID in Entwurfsquelle aufnehmen. A/B/A-Regressionen vorher rot; identische Einstellungen mit anderer ID zusätzlich geprüft |

- **Fünf native Speicherabläufe erfolgreich**: Inspector, Kompositionsbreite, aufgeklappte Timeline-Eigenschaft, Unicode-Canvastext und Clip-Anfang. Jede gespeicherte eigene Projektdatei direkt erneut geöffnet und Werte unabhängig aus der Engine geprüft.
- Zusätzlich echte Tastatur: fokussierte Deckkraft per Cmd+S auf 84 speichern, leere Eingabe mit sichtbarer Meldung zurückweisen, auf 56 korrigieren und erfolgreich speichern. Native Projektdatei unabhängig als JSON gelesen. Kompositionsbreite 800 und Canvastext „Gespeichert 🌿“ ebenfalls per echtem Cmd+S bestätigt.
- [Ungültige Eingabe](screenshots/round36-invalid-save.png) und [korrigiert gespeichert](screenshots/round36-focused-save.png) frisch aufgenommen und betrachtet: Meldung am Feld, Fokus und Nachbarcontrols erhalten, kein Überlappen.
- **787 Tests in 163 Dateien**, Typecheck und Produktionsbuild erfolgreich. Anschließend **71 Bereichstests in sieben Dateien** und Typecheck erfolgreich, einschließlich drei weiterer Varianten: ungültige Eingabe blockiert auch Save As, Öffnen und Import; Korrektur und anschließendes Save gelingen. Queue-Warten, Queue-Fehlererholung, Kontextwechsel und bereits laufende Eingaben abgesichert. Build meldet weiterhin große JavaScript-Chunks; kein Buildfehler.
- Zwei Gegenläufe scheiterten am Prüfharness: Text außerhalb seiner Clipzeit und falscher DOM-Setter für Textarea. Korrigierter vollständiger Gegenlauf erfolgreich. Präferenzen/Verlauf vor jedem Halt wiederhergestellt, eigene Instanzen beendet.


## Prüfrunde 37 — Kompositionserstellung und Ein-Frame-Grenze

- Erstellung, alle sechs Formate, ungültige Werte, Abbruch/Escape/Fokusrückgabe, Wiederholung, A/B/A und eine Komposition von genau einem Frame prüfen.
- BUG-061 (P2): Zwei Submits im selben Ereignisdurchlauf erzeugen zwei Kompositionsbefehle, bevor der Pending-State greift. Neuer beobachtbarer UI-Test vorher rot; synchronen Schutz ergänzen.

- BUG-061 korrigiert. **18 Kompositionstests in drei Dateien** und Typecheck erfolgreich. Gleichzeitiger Doppelsubmit, Pending-Abbruchschutz, abgelehnter Auftrag, Unicode-Entwurf und Retry/Abbruch geprüft.
- **Zwölf native Abläufe erfolgreich**: Button-/Escape-Abbruch samt Fokus und frischem Entwurf, fünf Validierungen ohne Mutation, alle sechs Formate samt exakt einem Undo, Ein-Frame-Navigation, A/B/A sowie tatsächliche Wiedergabepixel einer Ein-Frame-Ebene und Stop bei Frame 0.
- [Erstellung](screenshots/round37-create.png), [1100×760](screenshots/round37-create-compact.png) und [Ein Frame](screenshots/round37-one-frame.png) frisch betrachtet: Dialog und Aktionen passen. Große Schrift im letzten Bild stammt aus der 64×36-Fixture mit Standardtextgröße 80; die Nutzbarkeit solcher Miniaturkompositionen bleibt ein zusätzlicher UX-Prüfpunkt.
- Weitere Harness-Korrekturen: aktuellen Projektbaum statt alter Panel-Attribute verwenden, Typtext beim Namensvergleich beachten und vor Vorschauänderungen auf geladene/enabled Controls warten. Fehlversuche nicht als Produktbugs gezählt. Alle fünf vollständigen Vorschaupräferenzen/aktuelle Auswahl und Verlauf wiederhergestellt; eigene Instanzen beendet.

## Prüfrunde 38 — Eigenschaftstypen und Keyframe-Randfälle

- Boolean, Enum, RGBA, komplexes JSON, unvollständige Werte, gesperrte Ebenen und Property-Filter prüfen; Keyframes aktualisieren/navigieren/löschen/Undo-Redo, Ease-Varianten, Mehrfachauswahl sowie positives/negatives Stretch und Keys außerhalb der Komposition.

- BUG-062 (P2): Timeline-Keyframes ignorieren Shift/Cmd/Strg beim Anklicken. Dadurch ist die erwartete Mehrfachauswahl nicht möglich; ausgewählte und nicht ausgewählte Keys sehen zudem gleich aus. Modifikatortests und tatsächlichen Enginezustand prüfen und anbinden.

- BUG-063 (P2): Die echte Engine-Belegung von U (`anim.reveal`, `kind:keyframes`) verdrängt den Frontend-Fallback, aktualisiert aber nur den internen Engine-Zustand. Im sichtbaren Editor erscheinen keine animierten Eigenschaften. Nativ reproduziert, zusätzlich mit unveränderter und benutzerdefinierter Taste absichern.

- BUG-062/063 korrigiert. Projektübersicht der Engine liefert ausgewählte Keys mit Layer, Property-UID und Layerzeit. Inspector und Timeline verwenden denselben Auswahlbefehl; sichtbare Auswahl und Tooltip zur Mehrfachauswahl ergänzt. Vorher vier Auswahltests sowie zwei echte U-/F6-Belegungstests rot.
- **Zwölf native Abläufe erfolgreich**: RGBA/Undo/ungültige Alpha/Escape, Bool/Enum samt Undo, gesperrte Ebene, vorhandenen Key aktualisieren/Undo/Redo, Navigation/Mehrfachauswahl, drei Ease-Varianten, Mehrfachlöschung/Undo/Redo, ±200 % Stretch mit Keys außerhalb der Komposition sowie alle sieben Eigenschaftsfilter/Reset.
- Zusätzlich echte native Eingaben: Cmd-Klick wählt zwei Keys, AX-Zustand in Inspector und Timeline jeweils checked; echtes U zeigt den Animiert-Filter nach der Korrektur. [Ausgewählte Keys](screenshots/round38-selected-keys.png) und [Animiert-Filter](screenshots/round38-animated-filter.png) betrachtet. Schwarz im zweiten Viewer stammt aus der bewusst negativen Ebene mit Out am aktuellen Frame, nicht aus einem behaupteten Renderfehler.
- **802 Tests in 164 Dateien** vor der U-Korrektur und drei weiteren Fällen erfolgreich; danach **66 Bereichstests in fünf Dateien** und Typecheck erfolgreich. **63 Rust-Timeline-Tests** und **54 Tauri-Tests erfolgreich, fünf ignoriert**; native QA-Fixture neu gebaut. Neue Rust-Regression für die tatsächlich gemeldete Key-Auswahl erfolgreich. Kein kompletter neuer Gesamtstand aus den Bereichszahlen errechnet.
- Natives U war ein Produktfehler mit tatsächlicher Engine-Belegung; keine pauschale Erklärung über Fokus oder physische Tastatur angenommen. Alle Präferenzen/Verlauf wiederhergestellt, eigene Instanzen beendet.


## Prüfrunde 39 — Arbeitsbereich und Einstellungen

- Panelnavigation, Größenänderung/Persistenz, beschädigte Layoutdaten, kleine Fenster/Header, Theme und Update-Lebenszyklus prüfen.
- Codebefund: Eine bereits vorhandene, unversionierte `EditorLayout`-Komponente bietet verstellbare Panels, wird vom eigentlichen Editor aber nicht verwendet. Integration vorbereiten und nativ prüfen; bestehende fremde Dateien vor einem gemeinsamen Commit gesondert behandeln.

- BUG-064 (P2): Layoutspeicher akzeptiert negative/über 100 liegende Größen und leere beziehungsweise auf 0 summierte Layouts. Ein fehlgeschlagener Schreibzugriff wirft statt die aktuelle Oberfläche benutzbar zu halten. Neue Speicherregressionen vorher rot; validierte Proportionen und temporären Sitzungszustand mit sichtbarer Meldung ergänzen.
- UX-017 (P2): Theme-Auswahl erscheint im Einstellungs-Popup und erneut auf der Einstellungsseite. Einen verständlichen Ort auf der Seite behalten; Popup als kurze Navigation verwenden.

- UX-018 (P2): Beim schmalen, vertikal scrollenden Layout bleibt die Seitenleiste stehen, die Kopfzeile mit Befehlen/Einstellungen scrollt jedoch weg. Aktuelle 900-/640-Aufnahmen bestätigen es unter dem QA-Mindestgrößen-Override. Kopfzeile ebenfalls anheften und bei beiden Größen nachprüfen.

- BUG-065 (P2, responsive QA): Unter 650 px überschreibt die Canvas-Toolbar-Regel den macOS-Abstand der Kopfzeile mit 6 px. Logo/Befehle liegen dadurch unter nativen Fensterknöpfen. Nativ mit tatsächlichem Padding und Brand-Geometrie bestätigt; gemeinsamen Fenster-Inset auch im schmalen Header verwenden. Produktionsfenster hat weiterhin mindestens 1000 px.


- BUG-064/065 und UX-017/018 korrigiert. Benutzerfreigabe für die sieben zuvor unversionierten Layout-Dateien erhalten; Integration separat in `ac059d0`, Einstellungen/Header in `8d73dad` gesichert.
- **Zehn native Abläufe erfolgreich**: beschädigter Layoutspeicher, drei Keyboard-Separatoren, vier Rail-Ziele, Themes samt tatsächlicher Persistenz, 1100/900/640 px und Rückkehr auf 1440 px. Viewer und Eingabefeld bleiben dieselben DOM-Elemente. Drei zusätzliche echte Pointer-Drags verändern jeweils die separat nachgelesenen Splitterwerte.
- [Desktop](screenshots/round39-layout-desktop.png), [1100 px](screenshots/round39-layout-compact.png), [900 px](screenshots/round39-layout-stacked.png), [640 px](screenshots/round39-layout-narrow.png), [zurück](screenshots/round39-layout-returned.png), [verschoben](screenshots/round39-layout-dragged.png), [Popup](screenshots/round39-settings-popup.png) und [Dunkel](screenshots/round39-settings-dark.png) betrachtet. Header bleibt sichtbar, Abstand zu nativen Fensterknöpfen stimmt. Unter 1000 px nur QA-Mindestgrößen-Override; Produktionsminimum unverändert.
- Ein früher Resize-Versuch auf 900 px traf das Produktionsminimum, keinen App-Freeze. Zwischenaufnahmen zeigten die beiden anschließend korrigierten Headerfehler. Nur der vollständige abschließende Lauf wird gezählt. Theme, Layoutspeicher, Vorschaupräferenzen und Verlauf wiederhergestellt; eigene Instanz beendet.

## Prüfrunde 40 — Offene Entwürfe vor Beenden/Update

- BUG-066 (P1, Codebefund): Der Schutz vor Beenden/Update fragt nur den Engine-Dirty-Zustand ab. Ein fokussierter, noch nicht übernommener Entwurf kann bei zuvor sauberer Projektdatei deshalb ohne Speichern verloren gehen. Bereits laufende Editorbefehle, ungültige Entwürfe, Abbruch und Speichern prüfen; interne Projektwechsel dürfen dabei nicht auf ihre eigene Queue warten.

- BUG-066 in `2512fce` korrigiert. Alle sichtbaren Formulare werden vor globalem Save beziehungsweise Beenden/Update übernommen; nicht nur das aktive Feld. Zwei gleichzeitig offene Entwürfe bleiben erhalten, ungültige Nachbarformulare blockieren Save. Der Speicherstatus wird nach dem nativen Speichern aktualisiert. Interner Projektwechsel vermeidet das Warten auf seinen eigenen Queue-Auftrag.
- Vorher neun neue Entwurfsfälle und fünf Speicherstatusfälle rot; danach **71 Bereichstests in fünf Dateien** erfolgreich. Anschließend **823 Tests in 165 Dateien** und Typecheck erfolgreich (Runde 41, vor weiteren Änderungen).
- Tatsächliche native Prüfung in isoliertem QA-App-Bundle: Deckkraft 42 eingeben, Schließen öffnet [Speicherhinweis](screenshots/round40-quit-draft-prompt.png). „Abbrechen“ entfernt den Dialog und erhält 42; gespeicherte Datei enthält weiter 100. Erneut schließen/„Speichern“ beendet ausschließlich diese QA-App mit Exit 0; unabhängiges Lesen der Datei bestätigt 42. Ungültiger Entwurf blockiert zuvor das Schließen mit lokaler Fehlermeldung.
- Direkte CLI-Interaktion mit dem NSAlert der ungebündelten Example-Binary lieferte keine zuverlässig nachgewiesene Aktion. Ein bloß sichtbarer Hintergrundwert wird ausdrücklich nicht als erfolgreicher Abbruch gezählt. Abschließende Prüfung über das isolierte `.app`-Bundle, echten entfernten Dialog und unabhängig gelesene Datei. Präferenzen vor manueller Prüfung restauriert; eigene Instanzen beendet.
- Abmelden über das Standard-Clerk-Menü ist separat offen; dafür wird kein Entwurfsschutz behauptet.

## Prüfrunde 41 — Navigation und Renderliste

- Noch offene Zeilen mit tatsächlich ausgeführten Tests abgleichen; ein Dateiname allein gilt nicht als Prüferfolg.
- Befehlssuche, Popup-/Tastaturfokus, unbekannte Route, Demo/Erststart sowie Renderlisten-Retry und laufendes Tracking gezielt untersuchen.

- BUG-067 (P2): Globale Befehlssuche prüft weder `repeat` noch IME-Komposition und kann sich über einem anderen Dialog öffnen. Drei beobachtbare UI-Regressionen vor der Korrektur rot. Wiederholungs-/IME-/behandelte Ereignisse ignorieren und bestehende modale Oberfläche respektieren.
- Funktionslücke Tracking: Analyse läuft derzeit blockierend als atomarer Batch (`wait:true`); „Abbrechen“ ist währenddessen deaktiviert. Noch kein erfolgreicher Analyseabbruch nachgewiesen.

- UX-019 (P3): Unbekannte Route und Ladezustand sprechen Englisch („Page not found“, „Back to home“, „Loading…“), während Navigation/Editor Deutsch sprechen. Kurz und konsistent übersetzen; Rückweg zum Editor prüfen.

- BUG-068 (P2): Renderliste schützt Hinzufügen/Rendern nur über den äußeren, verzögert aktualisierten Busy-State. Gleichzeitige Submits können doppelte Einträge erzeugen; fehlgeschlagene Einträge haben zudem keinen sichtbaren Retry. Doppel-Submit im UI-Test vorher rot. Laufende Aktion synchron sperren, Fehler/Retry/Stoppen behandeln und Retry/Entfernen im Zeilenmenü bündeln.

- UX-020 (P2): „Demo öffnen“ in der dauerhaften Kopfzeile dupliziert die Einführung auf dem Startbildschirm und konkurriert beim Arbeiten mit Speichern/Export. Demo auf dem Startbildschirm und im bestehenden Befehlsmenü erreichbar halten; dauerhafte Toolbar-Aktion entfernen.

- BUG-067 in `172ab0b` und BUG-068 in `314f7a3` korrigiert. Drei Suchregressionen und ein Doppel-Submit zunächst rot; danach **18 Tests in vier Dateien**, sieben abschließende Renderlisten-Tests und Typecheck erfolgreich.
- **Sechs native Navigationsabläufe** und **vier native Renderlistenabläufe** erfolgreich. Reales fehlgeschlagenes Outputziel (Verzeichnis statt MP4), korrigierter Pfad, Retry ohne doppelten Auftrag, fertige H.264-Datei 128×72 per `ffprobe` bestätigt; Entfernen/Leerzustand erfolgreich. Stoppen zusätzlich im UI-Test, nativer laufender Stop separat offen.
- [Navigation](screenshots/round41-navigation.png), [unbekannte Route](screenshots/round41-unknown-route.png), [leere Liste](screenshots/round41-render-queue-empty.png), [fertiger Auftrag](screenshots/round41-render-queue-completed.png) und [Zeilenmenü](screenshots/round41-render-queue-menu.png) betrachtet. Unauffälligen Rücklink in klare gemeinsame Button-Aktion geändert; zu schmales Menü nach erster Aufnahme verbreitert. Übergroßer Fixturetext ist explizit gesetzte Größe 60 auf 128×72, keine Prüfung einer angepassten Standardgröße.
- Harness: synthetischer Klick fokussiert keinen Trigger, deshalb vor Fokusrückgabeprüfung ausdrücklich fokussieren. Ausblendende inert-Paletten sind bereits unbedienbar; auf aktive Oberfläche statt vollständigen Animations-Unmount warten. Ein Versuch, Fokus über die Tauri-QA-API zu erzwingen, war mangels Capability nicht erlaubt und wurde entfernt; keine Produktionsberechtigung erweitert. Nur die abschließenden vollständigen Läufe gezählt. Präferenzen/Verlauf restauriert, eigene Instanzen beendet.

## Prüfrunde 42 — Start und Demo

- UX-020 in `73cd9b7` korrigiert: keine dauerhafte Demo-Aktion in der Editor-Toolbar; Startfläche und bestehende Befehlssuche bleiben erreichbar. Fremde Save-/Toolbaränderungen separat belassen.
- **Vier native Abläufe erfolgreich**: leeres lokales Projekt ohne Verlauf, Projektübersicht/Leersuche/Escape/Fokusrückgabe, genau eine Hauptkomposition mit 1920×1080 und Demo aus dem bestehenden Befehlssystem mit nativem PNG. Kein echter Erstlogin daraus abgeleitet.
- **16 Start-/Menütests in zwei Dateien**, ein zusätzlicher Header-Test und Typecheck erfolgreich. [Startfläche](screenshots/round42-welcome.png) und [Demo](screenshots/round42-demo.png) betrachtet: Aktionen erreichbar, keine zweite Demo-Schaltfläche, Panels nicht überlagert.
- Die ersten Start-Harnessläufe warteten fälschlich auf eine Ebene im leeren Projekt beziehungsweise auf ein direktes aria-label statt Dialogtitel. Weitere Gegenprüfung wartete auf tatsächliche Fokusrückgabe nach Radix-Unmount. Korrigierter vollständiger Lauf erfolgreich; diese Harnessfehler nicht als Produktbugs gezählt. Verlauf/Präferenzen restauriert, eigene Instanzen beendet.
- Vollständige Rust-Engine-Suite: **1021 bestanden, fünf ignoriert**, keine fehlgeschlagenen Tests. Ignorierte Fälle nicht als geprüft gezählt.

## Prüfrunde 43 — Kontomenü und Abmelden

- BUG-069 (P1, Codebefund): Standard-Clerk-UserButton meldet unmittelbar ab; der Editor wird entfernt, ohne offene Entwürfe oder ungespeicherte Projekte zu schützen. Kontomenü auf die benötigten, klar benannten Profil-/Abmeldeaktionen begrenzen; vor Abmelden denselben geprüften Projektschutz anwenden. Abbruch, Fehler/Retry und parallele Aktionen testen. Echte externe Clerk-Sitzung bleibt ein separater Laufzeitnachweis.

- BUG-069 korrigiert. Profilverwaltung bleibt über Clerk verfügbar; direktes Abmelden verwendet den Entwurfs-/Projektschutz, hält das Menü bei Abbruch/Fehler bedienbar und sperrt konkurrierende Aktionen. Bewusster Verzicht auf einen unmittelbaren Sitzungswechsel im Standard-Clerk-Popup, der den Projektschutz ebenfalls umgehen würde.
- **46 Bereichstests in vier Dateien** und Typecheck erfolgreich. Abbruch, abgelehnter Save, abgelehnte Clerk-Aktion, Retry, doppelte Aktion, Profilaufruf und Browser ohne native APIs geprüft. Danach **840 Gesamttests in 167 Dateien** erfolgreich.
- **Drei native Menüabläufe** mit kontrollierten Profil-/Auth-Callbacks erfolgreich: Fehlertext ohne private Details, Retry/Pending-Sperren, identischer Editor/Viewer. Danach echte native Eingabe 42, „Abmelden“ → Speicherhinweis. „Abbrechen“ entfernt den Hinweis und erhält 42/Dirty; unabhängige Datei enthält 100. Zweiter Versuch/„Speichern“ schreibt 42 und ruft danach den kontrollierten Abmelde-Callback auf; unabhängige Datei und sauberer UI-Speicherstatus bestätigt.
- Kontomenü und nativen Hinweis direkt über aktuelle CUA-Screenshots betrachtet: neben dem Kontobutton ausgerichtet, kurze eindeutige Aktionen, keine Überlagerung der Fensterknöpfe. Hierfür kein separat gespeichertes Screenshotartefakt behauptet. Keine reale externe Clerk-Sitzung abgemeldet. Präferenzen/Verlauf vor manueller Prüfung restauriert; eigene QA-App danach beendet.

## Prüfrunde 44 — Kontrast und verbleibende Werteingaben (in Arbeit)

- Faint-Tokens werden bei Platzhaltern und fachlichen Canvas-Hinweisen verwendet. Tatsächlich gerenderte Farben in beiden Themes messen; Text muss lesbar bleiben. Maßstab: [WCAG 2.2, Kontrastminimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), 4,5:1 für normalen Text einschließlich Platzhaltern; inaktive Controls separat.

- BUG-070 (P2, nativ gemessen): Aktive Projekt-/Timeline-Suchplatzhalter haben im hellen Theme nur 2,478:1, im dunklen 3,170:1. Der fachliche Canvas-Hinweis erreicht 2,563:1 beziehungsweise 3,302:1. Ursache ist der für dekorative Inhalte gedachte `ink-faint`-Token. Auf den vorhandenen Text-Token `ink-3` umstellen, nicht die gesamte Farbpalette verändern; tatsächliche Browserfarben gegen den zusammengesetzten Hintergrund erneut messen.

- BUG-070 korrigiert. Acht native Messwerte nachher **5,420–5,947:1**, sechs vorher unzureichende Textpaare verbessert. [Vorher-/Nachher-Messwerte](round44-contrast-results.json) enthalten tatsächliche Vorder-/Hintergrundfarben und ungerundete Verhältnisse. Regression `scope=contrast&verify` lehnt Werte unter 4,5 ab.
- **42 Input-/Design-Token-Tests in zwei Dateien** und Typecheck erfolgreich. Helle und dunkle Oberfläche frisch über CUA-Screenshots betrachtet: fachliche Hinweise lesbar, Abstände/Controls erhalten. Nur diese acht Textpaare gemessen; kein pauschales WCAG-Zertifikat und keine Prüfung jedes grafischen Elements behauptet.
- Erster Kontrast-Harness ohne App-Theme-Brücke wechselte die DOM-Theme-Präferenz nicht. Auf tatsächlichem App-Router korrigiert, danach beide Themes gemessen. Ursprüngliche Präferenzen vor Halt restauriert und nach manueller Dark-Gegenprüfung nochmals per F8 mit bestätigtem `preferencesRestored` restauriert; eigene QA-App beendet.

## Prüfrunde 45 — Globale Suche und Befehlsfehler

- BUG-071 (P2): Cmd/Strg+F ist im Eingabefeld gesperrt, obwohl die globale Suche von dort erreichbar sein muss. Andere Editorkürzel müssen Texteingaben weiter respektieren, offene Dialoge dürfen durch die Suche nicht übergangen werden. Tastatur-Regression zuerst ausführen und anschließend nativ gegen tatsächliche Engine-Belegung prüfen.

- BUG-071 korrigiert. Eine Tastatur-Regression vorher rot; Save/Save As/Find teilen die explizite Input-Ausnahme, modale Oberfläche bleibt vorrangig. Direktes Fokussieren eines nativen Suchfelds nimmt es nicht mehr aus der Tab-Reihenfolge. **28 Tests in drei Dateien** und Typecheck erfolgreich.
- **Fünf native Abläufe erfolgreich**: unbekannter Befehl und Effekt ohne Änderung des Projekts/Propertybaums/der Auswahl, Cmd+F aus Kompositions-/Propertyfeld mit unverändertem Wert und Tab-Index, deaktiviertes Tracking ohne Videoquelle sowie bestehender Key beim Presetversuch erhalten. Nach Undo gelingt Anwenden und genau ein weiterer Undo entfernt das Preset.
- Zusätzlich echte native Tastatur: im Kompositionsnamen klicken, Cmd+F → tatsächlicher Fokus im Projekt-Suchfeld. Frische CUA-Aufnahme betrachtet: Fokusrahmen passt, Nachbarcontrols bleiben erreichbar. Kein separat gespeichertes Screenshotartefakt behauptet. Präferenzen/Verlauf restauriert; eigene QA-App beendet.

## Prüfrunde 46 — Laufender Export und Projektwechsel

- Tatsächlich laufenden nativen Export aus der Renderliste stoppen; gesperrte Änderungen und anschließende Wiederbenutzbarkeit prüfen. Danach neues Projekt während Hintergrundexport: Worker muss enden, alte Queue/Resultate dürfen nicht im neuen Projekt landen. Alle Ziele liegen ausschließlich im eigenen temporären QA-Ordner.

- BUG-072 (P3, nativ): Nach tatsächlichem Stoppen zeigt die Renderliste „User Stopped“ statt „Gestoppt“. Die Engine liefert einen lesbaren Statusnamen mit Leerzeichen, der Frontend-Parser erwartet den Enum-Namen ohne Leerzeichen. Fachlogik auf den stabilen Statuswert stützen und alle tatsächlichen Statuslabels übersetzen. Der erste Stop-Harness erwartete ebenfalls den falschen Labelwert; tatsächlicher Stop ist deshalb nicht als fertig gerenderter Job zu bewerten.

- BUG-072 korrigiert. Zwei Statuslabel-Regressionen vorher rot; danach **zehn Renderlisten-Tests in zwei Dateien** und Typecheck erfolgreich. Stabilen Enum-Status bevorzugen, tatsächliche Labels mit Leerzeichen auch ohne optionalen Enum übersetzen.
- **Zwei native Abläufe erfolgreich**: echte 512×288-/60-fps-/120-s-Komposition im Hintergrund rendern, im laufenden Zustand Änderungen gesperrt; Stop ergibt `UserStopped`, danach Entfernen/Leerzustand möglich. Zweiter laufender Export über tatsächlich bedienten Befehl „Neues Projekt“ abgelöst: neuer leerer Hauptkompositionskontext, kein alter Pfad/Queue/Job; vier weitere Abfragen ohne alte Ergebnisse.
- Eigene laufende Projektdatei vor dem Wechsel gespeichert, sodass dieser Gegenlauf keinen Dirty-Abbruchdialog verlangt. Schutzdialoge sind separat in Runden 36/40/43 geprüft. Nur die eigenen temporären Exportziele verwendet.
- Aktuellen Status „Gestoppt“ und freigegebene Felder/Aktionen in frischer CUA-Aufnahme betrachtet. Ein Rendern-Button bleibt bei ausschließlich gestopptem Eintrag bewusst deaktiviert; Retry liegt im Zeilenmenü. Kein separat gespeichertes Bildartefakt behauptet. Präferenzen/Verlauf restauriert, eigene QA-Instanzen beendet.

## Prüfrunde 47 — Native Dateidialoge und Zielkonflikt

- „Speichern unter“ auf bereits vorhandenes eigenes Testprojekt: Überschreiben abbrechen, Original-/Zieldatei unabhängig vergleichen, dann ausdrücklich bestätigen und neuen Pfad/Speicherstatus prüfen. Importdialog mit tatsächlichem PNG und Mehrfachauswahl, Abbruch ohne Zustandsverlust. Ausschließlich eigene Testkopien im temporären QA-Ordner öffnen/überschreiben.

- Native Gegenprüfung erfolgreich: vorhandenes Zielprojekt (Deckkraft 17) im macOS-Save-As-Picker wählen; Replace/Save jeweils abbrechen. Originalpfad bleibt, Editorwert 42/Dirty bleibt, Originaldatei unabhängig 100 und Zieldatei 17. Erneut Save As/Replace ausdrücklich bestätigen: neuer Pfad `Bestehend.ecproj`, sauberer Speicherstatus und unabhängig Datei 42; Original weiter 100.
- Nativen Projektpicker zusätzlich zum Öffnen von `Original.ecproj` verwendet. Ein PNG mit griechischem Buchstaben/Umlaut im Importpicker ausgewählt, tatsächlicher Projekt-/Timelineeintrag bestätigt. Zwei PNGs mit echter Cmd-Mehrfachauswahl importiert: vier Projektitems/vier Ebenen, ein Undo zurück auf zwei. Importpicker abbrechen erhält zwei Items/Ebenen und aktuellen Projektpfad. Abschließende tatsächliche Engineabfrage bestätigt zwei Ebenen.
- Erster Save-As-Texteingabeversuch ergänzte statt ersetzte den Dateinamen; eine weitere eigene Testdatei entstand, kein fremdes Ziel überschrieben. Nicht als Konfliktprüfung gezählt. Danach kompletten Zielnamen per AX setzen und vor Save nachlesen; kontrollierten vollständigen Abbruch-/Replace-Gegenlauf vom erneut geöffneten Original durchgeführt. Ein früher Scope-Name kollidierte mit einem vorhandenen Harness; getrennten Scope `file-dialogs` verwenden. Keine Produktfehler daraus abgeleitet.
- Nativen Hinweis und aktuelle importierte Darstellung über CUA betrachtet. Große 1024×1024-Quelle wird bei 100 % in 640×360 abgeschnitten; keine automatische Anpassung behauptet. Ursprüngliche Präferenzen/Verlauf nach manuellen Dialogen per F8 mit bestätigtem `preferencesRestored` restauriert; eigene QA-App beendet.

## Prüfrunde 48 — Globale Dateikürzel und Medienfähigkeit

- BUG-073 (P2, Code/native Beobachtung): Cmd+O aus einem fokussierten Eigenschaftsfeld öffnet keinen Picker; Open/Import/Kopie sind weiterhin durch den allgemeinen Input-Filter blockiert. Erwartete globale Dateikürzel vor Eingaben schützen und alle bestehenden Draft-Grenzen/Modal-Isolation behalten.
- BUG-074 (P2, Codebefund): Neues Projekt per Menü verwendet `startProject` mit Hauptkomposition, derselbe Engine-Shortcut erzeugt nur ein leeres Projekt. Gleichen fachlichen Ablauf für beide Eingabewege verwenden; Cancel muss den zweiten Befehl verhindern.
- BUG-075 (P3): Importierte PNG-Ebene bietet einen aktiven Audioschalter an, obwohl die Quelle kein Audio enthält. Tatsächliche Quellfähigkeit statt grober Layerklasse prüfen; WAV-/Video-/Kompositionsfälle erhalten.

- BUG-073/074: sechs neue Tastaturfälle vor der Korrektur rot. Globale Dateidialog-Befehle/New Project aus Feldern zulassen; New Project nutzt denselben `startProject`-Ablauf wie Menü/Startfläche. Abbruch verhindert Folgekomposition; 59 Bereichstests in drei Dateien erfolgreich. Native Gegenprüfung folgt.
- BUG-075: UI-Regression für PNG-Audio und verschachtelte Komposition vorher rot. Zusätzliche Rust-Abfrage-Regression nach Korrektur der Fixture-Enum-Bezeichnung ebenfalls fachlich rot (`hasAudio` fehlt). Engine-Übersicht um tatsächliche Audiofähigkeit ergänzen, diese im UI bevorzugen; bekannte Audiodateien und verschachtelte Kompositionen bleiben steuerbar.

- BUG-076 (P2, nativ): macOS meldet Cmd+Alt+N mit `key:"~"` und `code:"KeyN"`; logisches Matching verfehlt den Befehl. Alt-Buchstaben nach physischer Taste erkennen. Drei Regressionen mit tatsächlich verändertem Zeichen vorher rot, danach grün; falsche physische Taste löst weiter nichts aus. Auch Alt+Shift-Transformkürzel erhalten den passenden Tastencode im Test. Abschließend **60 Shortcut-/Entwurfstests in drei Dateien** erfolgreich.
- BUG-073/074/076 nativ bestätigt: Cmd+O und Cmd+I aus dem Kompositionsnamen öffnen jeweils genau einen echten Picker; Abbruch erhält den Kontext. Cmd+Alt+N zeigt den echten Speicherhinweis. Abbrechen erhält fünf Ebenen; Verwerfen erzeugt genau eine leere Hauptkomposition 1920×1080. Frische CUA-Aufnahme betrachtet: Panels und Controls ausgerichtet, keine Überlagerung. Keine separat gespeicherte Bilddatei behauptet.
- BUG-075: **22 UI-/Snapshottests in zwei Dateien**, **64 Rust-Timelinetests** und Typecheck erfolgreich. Drei native Abläufe bestätigen Bild/stummes Video ohne aktiven Audioschalter und tatsächliches Schalten/Undo für WAV und Unterkomposition. Frische native Darstellung kontrolliert. Bekanntes Audioformat bleibt auch bei altem fehlendem `has_audio` nutzbar; verschachtelte Kompositionen bleiben für Audio-Passthrough schaltbar.
- Alle temporären Medien stammen aus eigenen Fixtures. Präferenzen/Verlauf nach manueller Gegenprüfung per F8 mit bestätigtem `preferencesRestored` restauriert; eigene QA-App beendet.

## Prüfrunde 49 — Verständliche Verläufe

- UX-021: Verlaufseigenschaften zeigen dauerhaft technische JSON-Strukturen. Farbstopps, Positionen und Transparenz müssen ohne Formatwissen bearbeitbar sein. Kompakte Vorschau und aufklappbare Farbstopp-/Deckkraftfelder verwenden; technische Details bleiben geschlossen für Experten erreichbar. Bestehende Übernehmen-/Keyframe-/Entwurfsschutzlogik weiterverwenden.
- Geplante Gegenfälle: unvollständige Zahl, Alpha/Position außerhalb der Grenzen, leere Stoppliste, mehrere Stopps und Entfernen, Metadaten erhalten, Busy, Undo und Escape; echte native Verlaufseigenschaft einschließlich Engine-Speicherung prüfen.

- UX-021 umgesetzt: Vorschau und „Verlauf bearbeiten“ statt dauerhaftem JSON; Farbstopps mit Position, Farbe und Alpha. Deckkraftstopps und technische Details aufklappbar. Neue Stopps werden in freie Lücken mit interpolierten Werten eingefügt. Leere Listen bleiben nutzbar und lassen sich neu aufbauen. HDR-/Zusatzdaten bleiben beim Bearbeiten anderer Felder erhalten; bekannte technische Kurzformate weiterhin über native Validierung möglich.
- Native Prüfung zeigte Prozentwerte wie 40.000000596 durch Float32-Rückgabe. Anzeige auf sinnvolle Dezimalstellen begrenzt, unangetastete gespeicherte Werte nicht gerundet. Regression bestätigt beide Eigenschaften. Zusätzliche neue Regression zuerst rot: nach Engine-Sortierung muss ein eingefügter Stopp ausgewählt bleiben; Auswahl jetzt auch bei Float32-Abweichungen erhalten.
- **21 Bereichstests in vier Dateien** und Typecheck erfolgreich. Vollständige Frontend-Suite vor der letzten Auswahlkorrektur: **860 Tests in 169 Dateien** erfolgreich; die nachfolgende Auswahlkorrektur mit betroffenen Tests und Typecheck geprüft. Produktionsbuild erfolgreich; bestehende Warnung zum großen Hauptbundle bleibt bestehen.
- Vollständige Rust-Engine-Prüfung: **1022 Unit- und 27 Integrationstests erfolgreich**, fünf Unit-Tests ignoriert. Keine ignorierten Tests als ausgeführt gezählt.
- **Vier native Abläufe erfolgreich**: Controls ohne JSON öffnen, Positionsänderung bei erhaltenem Alpha/Deckkraft mit Undo/Redo, ungültiges Alpha ohne Engineänderung und Escape, sowie Stoppeinfügung mit stabiler Auswahl nach sortierter Engineantwort und einem Undo. Tatsächlich gerenderten rot-blauen Verlauf mit durchscheinendem Text, lesbare Prozentfelder und aufgeklappte Deckkraft frisch über CUA betrachtet; Inspector scrollt unabhängig, keine Überlagerung. Kein separat gespeichertes Screenshotartefakt behauptet.
- Erster Harness traf bei gleichnamigen verschachtelten Contents-Gruppen den falschen Trigger; auf tatsächlicher Vorfahrenkette präzisiert. Zweiter Harness verglich Float32 exakt mit Dezimalliteral; nach Sichtprüfung auf Toleranz korrigiert. Fixture hatte anfangs zusätzlich deckende Füllung; diese entfernt, danach sichtbaren Verlauf geprüft. Diese Harness-/Fixtureprobleme nicht als Produktfehler gezählt. Präferenzen/Verlauf restauriert und eigene QA-Instanzen beendet.

## Prüfrunde 50 — Verständliche Pfade

- UX-022: Pfadwerte sind ausschließlich JSON. Pfadform sichtbar machen und vorhandene Punkte über X/Y, offen/geschlossen und aufklappbare Tangenten bearbeiten; Metadaten und variable Maskenweichzeichnung erhalten. Technische Details bleiben ein zusätzlicher Tiefenzugang.
- Geplante Gegenfälle: leere Pfade, negative Koordinaten, unvollständige Zahl, abweichende Tangentenlängen, Escape, Busy, Fokus nach Engineantwort, gespeicherte Feather-Daten, native Speicherung/Undo/Redo und Vorschau.

- UX-022 umgesetzt: kompakte Bézier-Vorschau mit ausgewähltem Punkt, aufklappbare Punktwahl und X/Y sowie separate Tangenten. Offen/geschlossen über gemeinsame Auswahlliste; technische Details bleiben geschlossen erreichbar. Vorhandene Punkte bearbeiten, keine zusätzlichen Topologie-Buttons mit unvollständiger Feather-Behandlung eingeführt.
- **22 Bereichstests in fünf Dateien** und Typecheck erfolgreich. Prüfen leere Pfade, negative Koordinaten, leere Zahl/Escape, kurze Tangenten, Open/Closed, Fokus bei neuen Snapshots und Busy. Vorschau zusätzlich mit 150.000 Punkten ohne Argument-Stacküberlauf sowie extremen endlichen Koordinaten ohne ungültige SVG-Grenzen geprüft; daraus keine Performancezusage für ein Dropdown mit 150.000 Optionen abgeleitet.
- **Vier native Abläufe erfolgreich**: Vorschau/Punktfelder ohne JSON, Punktänderung bei erhaltenen Tangenten/Feather-Daten und Undo/Redo, leere Koordinate ohne Engineänderung/Escape sowie unabhängige Tangentenänderung mit Undo. Frische CUA-Aufnahme von tatsächlichem rotem Bézierpfad, Miniatur und Feldern betrachtet: Beschriftungen, Abstände und aufklappbare Tiefe nutzbar, keine Überlagerung. Kein separat gespeichertes Screenshotartefakt behauptet. Präferenzen/Verlauf restauriert; eigene QA-App beendet.

## Prüfrunde 51 — Fachliche Enum-Auswahl

- BUG-077 (P2, Code + native Sichtprüfung): Formgruppen, Füllungen und Striche zeigen Mischmodi als unbeschriftete Zahl; Pfadrichtung ebenfalls nur 0/1. Die Engine kennt diese fachlichen Optionen, gibt für speziell im alten UI dargestellte Properties aber keine Popup-Metadaten aus. Query-Metadaten ergänzen und vorhandene gemeinsame Auswahlliste nutzen; keine zweite Bedienoberfläche anlegen. Mischmodus-Reihenfolge und bestehende Projektwerte müssen erhalten bleiben.

- BUG-078 (P3, Regression): Ein gespeicherter Enum-Wert außerhalb der gelieferten Optionen erscheint als leeres Feld. Aktuellen unbekannten Wert sichtbar benennen und Austausch durch gültige Option ermöglichen; unbekannten Wert nicht still auf den ersten Eintrag ändern. Neuer UI-Test vor der Korrektur rot.

- BUG-077/078 korrigiert: Query ergänzt die tatsächlich von Renderer/Engine verwendeten 38 Mischmoduswerte und zwei relativen Pfadrichtungen, ohne gespeicherte Enum-Werte zu verändern. Bestehende Popup-Metadaten behalten Vorrang. Unbekannter Wert erscheint als deaktivierter benannter aktueller Eintrag; gültige Optionen bleiben wählbar.
- Beide Regressionen vorher rot: fehlende Query-Optionen und leeres unbekanntes Enum-Feld. Danach **65 Rust-Timelinetests**, **24 UI-/Propertytests in vier Dateien** und Typecheck erfolgreich. Native QA-App mit neuer Engine erfolgreich gebaut.
- **Zwei native Läufe mit jeweils fünf Abläufen erfolgreich**, einschließlich der bisherigen Verlauf-/Pfadfälle. Neue tatsächliche Dropdown-Prüfungen: Multiply schreibt exakt den von der Engine deklarierten Index und Undo stellt den vorherigen Modus her; Reversed schreibt Richtung 1 und Undo stellt Original her. Aufgeklapptes Mischmodusmenü und beschriftete Pfadrichtung über frische CUA-Aufnahmen betrachtet; innerhalb des Fensters scrollbar und am Auslöser angeordnet. Ein abgebrochener CUA-Verbindungsversuch lieferte keine Aufnahme; nach Neuverbindung die tatsächlichen Bilder geprüft. Kein separates Bildartefakt behauptet.
- Erster Shellaufruf aus falschem Arbeitsverzeichnis legte weder Dokument noch Test an; der daraus gefilterte 0-Test-Lauf zählt nicht. Tatsächliche Testdatei danach im Projektwurzelverzeichnis angelegt und fachlichen roten Gegenlauf ausgeführt. Präferenzen/Verlauf restauriert; eigene QA-Instanzen beendet.

## Prüfrunde 52 — Laufende Tracking-Analyse abbrechen

- UX-023 / BUG-079 (P2): Während Analyse ist Abbrechen deaktiviert. Der aktuelle atomare Batch blockiert den Engine-Ownerthread; ein normal eingereihter Stopp kann die laufende Analyse nicht erreichen. Nur den Button freizuschalten wäre wirkungslos.
- Vorgesehene Korrektur: auf genau den eigenen Auftrag begrenzte Abbruchkennung und direkter nativer Abbruchkanal; Analyse und Batch prüfen das Signal. Abbruch muss den gesamten Batch atomar zurücknehmen, einschließlich Tracker, Keyframes, Zeit, Auswahl und Undo-Historie. Erfolg behält genau einen Undo-Schritt. Späte/fremde Kennungen dürfen keine andere Analyse abbrechen. Pending bleibt bis zur tatsächlichen Enginebestätigung sichtbar.

- BUG-079 / UX-023 umgesetzt: Native Registrierung vor Einreihen des atomaren Auftrags, direkte Kennung-gebundene Abbruch-IPC, Signalprüfung im Worker und zwischen Batch-Schritten. Abgebrochener Batch stellt Projekt, Tracker, Zielkeys, Arbeitszeit, Auswahl und Undo-Historie wieder her. Normaler Abbruch wird als `cancelled` zurückgemeldet und nicht als Fehler oder Erfolg behandelt. Fremde/abgelaufene Kennungen bewirken nichts; Kennungen werden nach Abschluss freigegeben. Routingkennung wird vor strikter Engine-Parametervalidierung entfernt.
- Abbrechen bleibt während Analyse aktiv, Doppelanforderungen sind gesperrt, Zustand bleibt bis zur tatsächlichen Antwort pending. Fehlgeschlagene Abbruchverbindung erlaubt Retry. Ein bereits erfolgreich fertiger Auftrag wird durch ein verspätetes Abbruch-Ack nicht als zurückgenommen ausgegeben. Escape funktioniert auch mit Fokus außerhalb des Formulars; Modal-/Menüvorrang, IME, Tastenwiederholung und Modifikatortasten respektiert. Beim Entfernen des Editors wird der eigene noch laufende Auftrag ebenfalls zum Abbruch angefordert.
- **39 Bereichstests in fünf Dateien**, Typecheck und Produktionsbuild erfolgreich. Gesamte Frontend-Suite: **880 Tests in 172 Dateien erfolgreich**. Gesamte Engine-Suite: **1025 Unit- und 27 Integrationstests erfolgreich**, fünf Unit-Tests ignoriert. Tauri-Library: **58 erfolgreich, fünf ignoriert**. Bestehende Hauptbundlegrößenwarnung bleibt; keine ignorierten Fälle als geprüft gezählt.
- Engine-Worker-Gegenlauf setzt das Signal deterministisch erst nach echten bearbeiteten Videoframes; Projekt-Arc, Auswahl/Zeit, History und fehlender Tracker danach unverändert. Erfolgsgegenlauf bleibt genau ein Undo und unterstützt Redo. Native Ownerthread-Prüfung belegt vor Ausführung registrierten Abbruch, fehlerfreie `cancelled`-Antwort, identischen Snapshot, wirkungslose fremde/späte IDs und anschließende weitere Bearbeitung. Kennungsgrenzen, doppelte Registrierung und nichtatomare Aufträge zusätzlich geprüft.
- **Drei tatsächliche native Videoabläufe wiederholt erfolgreich**, mit 30-s- und 300-s-Fixture: nach sichtbarem Busy und weiterer Wartezeit Button beziehungsweise Escape an `document.body` (außerhalb des Formulars) auslösen, danach gesamter Engine-Snapshot unverändert und kein Fehlerhinweis. Anschließend frische kurze Analyse erfolgreich, ein Undo zurück und Redo mit wieder vorhandenen Zielkeys. Nur eigenes temporäres Video verwendet. Ein Dekodier-/Analyseschritt wird zwischen Signal und Rücknahme noch beendet; keine sofortige Unterbrechung innerhalb fremder Decoder-/GPU-Aufrufe behauptet.
- Aktuellen Tracking-Dialog frisch über CUA betrachtet: Quell-/Zielname, Zahlenfeld und beide Aktionen passen ohne Überlagerung. Manuelle Aufnahmeversuche nach Start trafen bereits fertige Läufe (900/9000 Keys); diese Bilder belegen keinen laufenden Abbruch. Auch verzögerter visueller Versuch meldete `unchanged:false`, weil der Auftrag vor physischem Escape fertig war; nicht als Abbrucherfolg gezählt. Busy-/Abbruchnachweis stammt aus den gezielt laufend ausgelösten nativen Abläufen und Worker-Tests. Kein separat gespeichertes Screenshotartefakt behauptet. Temporäre visuelle Timer anschließend entfernt. Präferenzen/Verlauf restauriert, eigene QA-Instanzen nach Prüfung beendet.
- Erste neue Rust-Testfassung hatte ungültige Dezimalliterale und wurde vor fachlicher Ausführung korrigiert. Erste Ereigniserwartung war zu streng: ein normaler `ProjectChanged` nach Rollback ist erforderlich, fehlerhafte Toasts und verlorene Zustände sind es nicht; präzisiert. Der vor der UI-Korrektur rote Cancel-Test belegt den tatsächlich deaktivierten Button.

## Prüfrunde 53 — Große Keyframe-Mengen

- BUG-080 (P2, Code/native Langlauf): 9000 Tracking-Keys erzeugen 9000 interaktive Marker plus sämtliche Bearbeitungszeilen bereits im geschlossenen Inspectorbereich. Zehntausende Controls und Tooltip-Instanzen belasten DOM und Accessibility; die Miniatur wird zum überlagerten schwarzen Band. Versteckte Zeilen erst beim Öffnen erzeugen, lange Listen begrenzen und den Zugriff auf jeden Key per Zeit/Index erhalten. Vorher-/Nachher-DOMzählung und native Bearbeitung entfernter Keys einschließlich Undo prüfen.

- BUG-080 korrigiert. [Native DOMzählung](round53-keyframe-dom.json): derselbe Bereich mit 9000 Keys vorher **36.001 Buttons / 9000 versteckte Zeilen**, nachher initial **ein Button / keine versteckten Zeilen**. Große Mengen erhalten einen zentralen, zugänglichen Navigator und eine SVG-Dichteanzeige; kleine Mengen behalten direkte Marker. Bearbeitung lädt höchstens 100 Zeilen pro Seite. Damit wird DOM-Arbeit reduziert; kein ungemessener Geschwindigkeitsfaktor behauptet.
- **26 Bereichstests in drei Dateien** und Typecheck erfolgreich. Neue Begrenzungsregression vor der Korrektur rot. Entfernte Keys, Keyboard/Home/End, negatives Stretch, Shift-Auswahl, Pointer-Commit erst beim Loslassen, Escape/sekundäre Taste, assistive Werteänderungen zwischen weit entfernten Keys, Busy-Fokuserhalt, ungültige Seiten, Lösch-Clamp und Kontextwechsel geprüft. Tatsächliche Zeitnavigation wechselt die Bearbeitungsseite; ausgewählte Zeilen sichtbar markiert und für Screenreader benannt.
- **Fünf native Abläufe erfolgreich**: begrenzter geschlossener Bereich, End bis Key 9000 bei erhaltenem Fokus, Key auf Seite 80 löschen und mit einem Undo zurück, Shift-Mehrfachauswahl mit zwei markierten Zeilen, sowie Scrollen bei sichtbarer Seiten-/Schließen-Steuerung. Geöffnet **303 Buttons / 100 Zeilen**. Native Pointerbedienung zusätzlich tatsächlich über CUA: Klick ergibt 150 s/Key 4501; physisches End ergibt 299,967 s/Key 9000, Shift+Links ergibt zwei Keys und hält Fokus. Native AX-Wertsetzung änderte den Slider nicht; daraus kein weiterer erfolgreicher Accessibility-Lauf abgeleitet. Assistive Input-Ereignisse sind automatisiert geprüft.
- Aktuelle helle und dunkle Oberflächen frisch betrachtet: kompakte Navigation, Seitensteuerung, markierte Zeilen und fixierter Schließen-Schalter ohne Überlagerung. Animations-Clipping im betroffenen Vorfahrenpfad auf `overflow: clip` begrenzt, damit Sticky-Steuerung im eigentlichen Inspector-Scrollbereich funktioniert; bestehende Disclosure-Bewegung bleibt erhalten. Geschlossen bleibt der Editor nach erstem Öffnen auf eine begrenzte Seite beschränkt. Kein separat gespeichertes Screenshotartefakt behauptet.
- Erster Scrollbefehl auf AX-Container bewegte den Bereich nicht; Pointer-Scroll im tatsächlich sichtbaren Inspector bestätigte das Problem. Ein späterer QA-`scrollIntoView` verschob auch äußere Scrollbereiche; Aufnahmehilfe auf den konkreten Inspector begrenzt, danach erneut geprüft. Eine neue Unit-Abfrage war zwischen Zeitcaption und Zeile mehrdeutig; auf die Zeile eingeschränkt. Nicht als Produktbugs gezählt. Theme/Verlauf/Präferenzen per F8 mit bestätigtem `preferencesRestored` restauriert, eigene QA-Instanzen beendet.

## Prüfrunde 54 — Lange und gebrochene Zeitraster

- BUG-081 (P2, nativ + Code): Im 300-s-Projekt wiederholen sich Lineallabels als `00:00f`; Minuten/Stunden werden abgeschnitten. Passende Zeitbestandteile über die gesamte Achse konsistent anzeigen.
- BUG-082 (P2, Code): Frontend-Timecode berechnet Frames mit gerundeter Nominalrate statt tatsächlicher Rate. Bei NTSC und anderen gebrochenen Raten laufen Framezahlen vom Engine-Timecode weg. Engine verwendet tatsächliche Framezählung und eine aufgerundete Timecodebasis; dieses NDF-Verhalten angleichen.
- BUG-083 (P2, Code): Bei einer nicht framegenauen Kompositionsdauer klemmt `snapTimelineTime` an `duration − frameDuration`; das ist dann selbst kein Frame. Letzten tatsächlichen Frame vor dem exklusiven Ende verwenden. Null/ungültige Daten dürfen keine NaN-/Infinity-Achsen erzeugen.

- BUG-084 (P2, nativ reproduziert): WebKit rundet den Range-Regler mit Sekunden-Schrittweite 1/29,97 am Maximum von Frame 8990 auf 8989 zurück. Erfasste DOM-Werte: max 299,96633333333335, step 0,03336666666666667, tatsächlich value 299,932966666667. Ganzzahlige Framewerte im nativen Range verwenden, Sekunden nur an der Schnittstelle umrechnen; zugänglichen Timecode erhalten.

- BUG-081–084 korrigiert: vollständige lange Lineallabels, tatsächliche NDF-Framezählung einschließlich dreistelliger Frames bei 120 fps, gemeinsame framegenaue Endgrenze für beide Timelineansichten und Scrub-Vorschau sowie ganzzahliger nativer Regler mit zugänglichem Timecode.
- Neue Gegenläufe vor Korrektur rot: sieben Zeitraster-/Timecodefälle, nicht erreichbarer letzter Frame in der Ebenen-Timeline sowie NTSC-Reglergrenze. **55 Bereichstests in sechs Dateien**, danach mit zwei weiteren Timecodefällen die **vollständige Frontend-Suite: 901 Tests in 173 Dateien erfolgreich**. Typecheck und Produktionsbuild erfolgreich; bestehende Warnung zur Hauptbundlegröße bleibt.
- Native Läufe für fünf Minuten, zwei Stunden und 30000/1001 fps: eindeutige Lineallabels ohne gemessene Überlagerungen, richtiger NDF-Minutenwechsel und tatsächliches Erreichen des letzten Frames. WebKit-Fehler vor Korrektur mit DOM-Werten nachgewiesen; danach max/value 8990 und step 1. Physische Home-/End-Tasten zusätzlich über CUA: Frame 0 und 8990 mit passendem Timecode. Frische native Aufnahmen von langen und NTSC-Timelines auf Abstände und Überlagerungen betrachtet. Keine separat gespeicherte Bilddatei behauptet.
- Ein neuer UI-Test setzte den Regler zunächst auf seinen bereits vorhandenen Wert; React löst dabei erwartungsgemäß keine Änderung aus. Test führt jetzt eine tatsächliche Hin-/Rückbewegung aus. Keine Produktkorrektur daraus abgeleitet. Präferenzen restauriert und eigene QA-Instanzen beendet. Nicht framegenaue Dauer als Daten-Gegenfall automatisiert geprüft; der native Kompositionsdialog quantisiert seine Dauer bereits selbst.


## Prüfrunde 55 — Timeline-Zustand bei Projektwechseln

- BUG-085 (P2, Code): Die vorhandene, noch unversionierte View-State-Integration setzt ihren Cache bei „Speichern unter“ zurück, obwohl dasselbe Projekt weiterbearbeitet wird. Umgekehrt kann ein anderes ungespeichertes Projekt mit denselben IDs alten Cache erhalten. Tatsächliche `projectGeneration` aus der Befehlsgrenze statt Pfad-/Namensheuristik verwenden. Zoom, Suche und aufgeklappte Zeilen beim Speichern erhalten; bei neuem Projekt auch mit identischem Pfad/IDs isolieren.

- BUG-085 korrigiert und vorab nativ reproduziert: Save As ersetzte Controls und verlor Suche/Zoom. Zwei neue Hook-Gegenläufe vorher rot, danach **49 Bereichstests in vier Dateien** und Typecheck erfolgreich. Drei native Abläufe bestätigen erhaltene DOM-Controls und Werte bei Save As/fehlgeschlagenem Öffnen sowie leeren Cache bei erfolgreichem Wechsel mit wiederverwendeten IDs. Aktuelle Oberfläche frisch betrachtet, keine Überlagerung.
- Die vier vorgefundenen View-State-Dateien samt Integration wurden nach ausdrücklicher Freigabe in `bb5e808` übernommen. Andere fremde Änderungen bleiben getrennt. Der nicht mehr verwendete vorgefundene `project-items-key.ts`-Entwurf wurde nicht mit aufgenommen.
- Harness präzisiert: getrennte Renderzyklen zwischen zwei Zoomklicks, erwartete Fehler ohne allgemeine Fehlerfrei-Assertion und Abwarten des bestehenden Error-Exit-Übergangs vor Erfolgsprüfung. Die Meldung war nach dem Übergang verschwunden; kein weiterer Produktfehler daraus abgeleitet. Präferenzen nach den nativen Läufen restauriert.

## Prüfrunde 56 — Noch offene native Gegenläufe

- Gültiges anderes Projekt aus „Zuletzt verwendet“ tatsächlich über die Übersicht geöffnet: eigener Dateipfad und dessen abweichender Inhalt bestätigt. Nur eigene A/B-Fixtures verwendet.
- Echter macOS-Exportordnerdialog: eigenes temporäres Exportverzeichnis per Systemnavigation gewählt, übernommenen `/private/tmp/.../exports`-Pfad im App-Feld kontrolliert. Zweiten Dialog abgebrochen; zuvor gewählter Ordner bleibt erhalten. Aktuellen Exportdialog frisch betrachtet, Ziel und Aktionen erreichbar, keine Überlagerung. Kein Export in fremde Verzeichnisse. Verlauf/Präferenzen per F8 nach manueller Gegenprüfung wiederhergestellt und eigene Instanz beendet.
- Schnitt-Redo nativ erfolgreich: zwei Schritte stellen exakt drei Ebenen mit denselben Grenzen und unveränderter Arbeitszeit wieder her; erneutes zweifaches Undo kehrt vollständig zurück. Match-Cut-Redo führte zu BUG-086 und wurde in Runde 57 korrigiert und geprüft.


## Prüfrunde 57 — Sichtbares Wiederherstellen erzeugter Kompositionen

- BUG-086 / UX-024 (P2, nativ): Undo entfernt eine erzeugte Match-Cut-Komposition und wechselt zur vorherigen. Redo stellt deren Daten wieder her, zeigt aber weiterhin die vorherige Komposition; die Wiederholung wirkt aus Nutzersicht wirkungslos. Beim Redo genau einer neu wiederhergestellten Komposition diese öffnen. Normale Bearbeitungen und mehrdeutige Wiederherstellung mehrerer Kompositionen dürfen aktuelle Navigation nicht willkürlich ändern. Auswahl/IME über die bestehende Kompositionsaktivierung behandeln.


## Prüfrunde 58 — Lesbarer Starttext in kleinen Kompositionen

- UX-025 (P2, nativer Befund aus Runde 37): Standardtext mit 80 px ragt in 64×36-Kompositionen weit aus dem Bild. Die Engine soll die Anfangsgröße auf ein Viertel der kleineren Bildkante begrenzen, höchstens ihre bisherige Standardgröße. Explizit gewählte Schriftgrößen und vorhandene Texte bleiben unverändert. Erstellmenü und Canvas sollen denselben Engine-Standard verwenden, auch in der Live-Vorschau.


## Prüfrunde 59 — Aktualisierte, projektgebundene Thumbnails

- BUG-087 (P2, native Aufnahme + Code): Nach einer Inhaltsänderung bleibt das Projektthumbnail auf dem alten Bild, wenn Item-Metadaten gleich bleiben. Cache-Key enthält nur Itemdaten; Engine-Bearbeitungen invalidieren die Vorschau nicht. Zudem dürfen identische Item-IDs und Metadaten nach Projektwechsel keine alte Vorschau anzeigen. Gemeinsame Invalidierung nach tatsächlichen Bearbeitungen; separater Projektnamensraum, vorhandenes Bild während normaler Aktualisierung erhalten und parallele Header-/Listenbilder deduplizieren.


### Nachweise zu Runde 57

- Neuer Engine-Gegenlauf vor Korrektur rot. Genau eine wiederhergestellte Komposition wird über bestehendes `open_comp` aktiviert; normale Bearbeitung und mehrdeutige Mehrfacherstellung behalten die Navigation. **1028 Engine-Unit- und 27 Integrationstests erfolgreich**, fünf Unit-Tests ignoriert; nach der zusätzlichen Schriftkorrektur erneut **1029 + 27 erfolgreich**.
- Native QA-App neu gebaut. **Alle 36 Match-Cut-Kombinationen** (drei Formate × drei Stile × zwei Dauern × zwei Schnittraten) erfolgreich: generieren, Pixel prüfen, ein Undo zur ursprünglichen Komposition, Redo mit identischem vollständigem Kompositionssnapshot und erneut Undo. Dazu zwei Validierungs-/Preview-Abläufe. Separater Halt direkt nach Redo: aktive erzeugte 1080×1920-Komposition mit tatsächlichen Bildinhalten und Timeline frisch betrachtet, keine UI-Überlagerung. Präferenzen restauriert; eigene QA-App beendet.

### Nachweise zu Runde 58

- UX-025 korrigiert: neue Textdokumente verwenden den bisherigen Engine-Standard von 72 px, begrenzt auf ein Viertel der kleineren Kompositionskante (mindestens 1 px). Explizite Größen überschreiben diesen Startwert weiter. Menü, Canvas-Vorschau und Commit entfernen ihren festen 80-px-Zwang. Vorhandene Dokumente werden nicht geändert.
- Engine-Regression mit Quer-/Hochformat 64×36, 1920×1080 und schmalem 4×4096 vor Korrektur rot; explizite 80 px bleiben auch im kleinen Format erhalten. UI-Regression für gleiche Preview-/Commitparameter ebenfalls vorher rot. Danach **26 UI-Tests in zwei Dateien**, Typecheck, Produktionsbuild und **905 Frontendtests in 174 Dateien** erfolgreich. Gesamte Engine **1029 Unit- und 27 Integrationstests erfolgreich**, fünf ignoriert.
- Zwei ältere Essential-Graphics-Farbproben wurden vom nun passenden kleineren weißen Beispieltext beeinflusst. Ihre Fixture gibt jetzt ausdrücklich die vorherigen 72 px an; strenge Farbgrenzen und eigentliche Override-/Templateprüfungen unverändert. Danach gesamte Engine erneut grün. Keine gelockerten Farberwartungen.
- Zwei native Abläufe erfolgreich: Menü erstellt genau eine Textebene mit 9 px, sichtbare Pixel ohne Kontakt zum Bildrand, Undo/Redo erhält den Wert. Canvas erstellt ebenfalls 9 px und ist ein Undo-Schritt. Frische Aufnahme des tatsächlich passenden Texts in 64×36 betrachtet; die sichtbare Vergrößerungsunschärfe stammt aus der starken Darstellung der kleinen Pixelauflösung. Keine separate Screenshotdatei behauptet. Eigenes Testprojekt, Präferenzen restauriert und eigene Instanz beendet.
- Vorhandenes Erstellmenü, Props/Test sowie benötigte Menü-/Tab-Integration und Styles sind geprüft und nach ausdrücklicher Freigabe übernommen. Andere fremde Zeilen, insbesondere der Eigenschaftenfilter, bleiben getrennt.

### Nachweise zu Runde 59

- BUG-087 vor Korrektur nativ bestätigt: tatsächliche Kompositionspixel enthalten Text, Headerthumbnail bleibt leer. Derselbe automatische Pixelgegenlauf nach Korrektur erfolgreich. Gemeinsamer Provider invalidiert nach Bearbeitungsrevision, erhält vorhandene Bilder während normaler Aktualisierung und nutzt einen eigenen Cache-Namensraum pro erfolgreichem Projektwechsel.
- **26 Bereichstests in vier Dateien** und Typecheck erfolgreich. Neue beobachtbare Fälle: Header-/Listenbild teilen eine Anfrage; beide aktualisieren sich ohne verlorenes bisheriges Bild; identische Metadaten im anderen Projekt zeigen kein vorheriges Bild; eine verspätete alte Antwort überschreibt kein neueres Thumbnail. Unveränderte Revision erzeugt keine weitere Anfrage.
- Drei native Abläufe der kleinen Text-Fixture einschließlich Thumbnail-Pixelvergleich erfolgreich. Frische Aufnahme zeigt denselben Text in Header-/Listenminiatur und Hauptvorschau. Bestehender nativer Inspector-Lauf mit Textformat, ungültiger Größe sowie absichtlich kaputtem Thumbnail und Erholung erneut erfolgreich. QA-Cache-Key an Projektnamensraum angepasst. Präferenzen restauriert, eigene Instanzen beendet.


## Aktueller Abschlussstand der lokal ausführbaren Prüfungen

- Gesamte Frontend-Suite auf dem aktuellen Arbeitsstand: **908 Tests in 175 Dateien erfolgreich**. `bun run build` einschließlich Typecheck erfolgreich; bestehende Hauptbundlegrößenwarnung bleibt. Kein Test-Timeout pauschal erhöht.
- Gesamte Engine-Suite nach den Rust-Korrekturen: **1029 Unit- und 27 Integrationstests erfolgreich**, fünf Unit-Tests ignoriert. Native QA-App erfolgreich neu gebaut. Tauri-Library zuletzt in Runde 52 mit 58 erfolgreichen und fünf ignorierten Tests geprüft; seitdem keine Tauri-IPC-/Konfigurationsänderung. Keine ignorierten Fälle als ausgeführt gezählt.
- Abschließende native Gegenläufe: **29 Workspace-Abläufe**, **fünf Abläufe mit 9000 Keys**, **vier Projekt-/Save-As-/Verlauf-Abläufe**, drei kleine Text-/Thumbnail-Abläufe und zwei Inspector-/Fehlerfallback-Abläufe erfolgreich. Dazu die 36 Match-Cut-Kombinationen einschließlich Redo aus Runde 57. Screenshots, physische Home/End-Navigation und tatsächlicher macOS-Exportordnerdialog sind in den jeweiligen Runden dokumentiert.
- Physische Dropdown-Prüfung ergänzt: Bildformat öffnen, Home zum ersten aktiven Eintrag, End zum letzten aktiven Eintrag, Pfeil hoch und Escape. Aktuelles Benutzerdefiniert/640×360 bleibt erhalten; Fokus kehrt auf den Auslöser zurück. Kein Enter-Commit daraus behauptet.
- Alle eigenen gehaltenen QA-Instanzen beendet, Testpräferenzen/Verlauf restauriert. Ausschließlich eigene Projekte und Medien verwendet. Ein versehentlich erstelltes Vollbildartefakt mit anderen Fenstern wurde entfernt und wird nicht veröffentlicht. Temporäre eigene Medien bleiben für reproduzierbare weitere Gegenläufe erhalten.
- Neue Korrekturen separat gesichert: `d25d8f0` Zeitraster/NTSC, `2d3774c` sichtbares Kompositions-Redo, `4811f0b` passende Text-Erstellung, `4e7162a` aktuelle projektisolierte Thumbnails. Die zuvor ausdrücklich freigegebenen Layout-Dateien (`ac059d0`) und Input-Zeilen (`314f7a3`) sind bereits committed.

### Verbleibende konkrete Voraussetzungen und Freigaben

- [x] Timeline-Zustandsdateien samt geprüfter Save-As-Korrektur und Integration nach ausdrücklicher Freigabe committed (`bb5e808`).
- [x] Erstellmenü, Typ/Test sowie zugehörige Tab-/Toolbar-Integration nach ausdrücklicher Freigabe committed (`59ae70a`); Standardtext-Korrektur integriert. Andere fremde Änderungen bleiben getrennt.
- [ ] Echter Login/abgelehnter Login, externer Profil-/Tokenrefresh-/Benutzerwechsel-/Offlinezyklus mit geeignetem Testkonto und Backend. Kontrollierte Service-Fälle sind automatisiert geprüft; keine echte externe Sitzung verändert.
- [ ] Signiertes Update tatsächlich herunterladen, installieren und neu starten sowie frischer Installationsstart in der Releaseumgebung. Entwicklungsprüfungen und Schutzlogik ersetzen diesen Lauf nicht.
- [ ] Windows/Linux und native Betriebssystempräferenz für reduzierte Bewegung auf passenden Testsystemen. Auf dieser macOS-Laufzeit keine plattformfremde Prüfung behaupten.
Weitere Prüfgrenzen: Die gemeinsamen Tastaturmechanismen und die benannten nativen Abläufe sind geprüft. Nicht jede Tabfolge jedes Dialogzustands wurde physisch wiederholt; Kontrastmessungen betreffen die dokumentierten Paare. Diese Grenzen bleiben bei den jeweiligen Inventarzeilen sichtbar.

Die 279 Inventarzeilen behalten ihre konkreten Nachweise und Teilprüfungsgrenzen. Dieser Stand bedeutet nicht „jedes Feature und jede denkbare Kombination garantiert fehlerfrei“.


### Abschluss der freigegebenen Integrationen

- `bb5e808`: vier Timeline-Zustandsdateien, zugehörige Integration und Save-As-Regressionen übernommen.
- `59ae70a`: Erstellmenü mit Typ/Test, Menü-/Toolbar-Integration und Erhalt inaktiver Tabs einschließlich zugänglicher Ausblendung und Regression übernommen.
- Vor beiden Commits erneut **58 Tests in sieben Dateien** und Typecheck erfolgreich. Nur die freigegebenen Teiländerungen gestaged; Eigenschaftenfilter, Input-Migrationen und andere vorhandene Änderungen bleiben getrennt. Die bereits nativ und visuell geprüften Implementierungen wurden für diese Commits nicht verändert; kein erneuter nativer Lauf oder Build für die reine Commitübernahme ausgeführt.

## Prüfrunde 60 — Vektorfelder und zusammenhängende Eingaben

- Offene Nachweise F144/F154: echte Position X/Y/Z gemeinsam bearbeiten; Wechsel zwischen Achsen darf keinen Teilwert speichern. Ungültiges/leeres X bei geändertem Y muss das gesamte Schreiben blockieren; Escape muss alle Achsen restaurieren. Gültige Dezimal-/Negativwerte atomar übernehmen, Fokus/DOM erhalten und ein Undo/Redo prüfen.
- Zusätzlich Wiederholung von Enter/Blur und Zustand nach Engine-Rückgabe prüfen. Zunächst nur eigene isolierte QA-Komposition verwenden.

## Prüfrunde 61 — Fehler beim Dekodieren von Vorschaubildern

- BUG-088 (P2, Code): Der Legacy-PNG-Pfad von `CompositionFrame` hat keine Fehleranzeige. Ein ungültiges `data:image/png;base64,...` besteht die Transportprüfung, scheitert aber im Bilddecoder und lässt nur eine defekte Vorschau zurück. Decoderfehler sichtbar benennen und bei neuer gültiger Quelle automatisch erholen; native Pixel-Canvas-Darstellung unverändert erhalten.
- Vor Implementierung Regression für PNG-Fehler, neue gültige Quelle und Übergang zu rohen Pixeln ergänzen; tatsächlichen WebView-Decoder separat prüfen.


### Nachweise Runde 60

- Drei native Abläufe erfolgreich: unvollständiges X und geändertes Y bleiben lokal, Submit meldet Fehler ohne Engineänderung, Escape restauriert alle Achsen. Gemeinsames Speichern von `[-120.25, 210.5, 32]` erhält fokussiertes Z-Feld samt DOM; ein Undo/Redo betrifft den gesamten Vektor. Mehrfachsubmit und Blur unveränderter Werte erzeugen keine weitere History-Stufe. Kein neuer Produktfehler gefunden.
- [Aktuelle Vektorfelder nach Undo](screenshots/round60-vectors.png) nativ betrachtet: alle drei Achsen sichtbar, Felder und Aktionen ohne Überlagerung. Eigene isolierte Komposition; Präferenzen vor Halt restauriert und eigene Instanz beendet.

### Nachweise Runde 61

- BUG-088 korrigiert: tatsächlicher PNG-Decoderfehler zeigt „Vorschau konnte nicht geladen werden.“ Eine neue Bildquelle oder rohe Pixel ersetzen den Fehlerzustand. Neue Regression vorher rot, danach **32 Tests in vier Dateien** und Typecheck erfolgreich. Rohpixel werden weiterhin vor Paint gezeichnet; unveränderte Pixel werden nicht erneut geschrieben.
- Zwei native Abläufe erfolgreich: echtes defektes PNG im WebView löst Feedback aus und entfernt das defekte Bild; anschließend dekodiert dieselbe Komponenteninstanz ein tatsächlich von der Engine geliefertes PNG. Dies ist kein erzwungener GPU-/Engineabsturz, sondern die tatsächliche Decoderfehlergrenze F132.
- [Fehlerzustand](screenshots/round61-preview-error.png) und [Erholung](screenshots/round61-preview-recovered.png) frisch betrachtet. Das kleine Feld unten links ist ausschließlich die isolierte QA-Fixture. Erste Aufnahme zeigte außerhalb des Editors einen fehlenden Panel-Token; global verfügbaren Plate-Token verwendet und Fehlerdarstellung erneut lesbar geprüft. Hauptvorschau bleibt unbeeinträchtigt.
- Native Beobachtung über agent-desktop, da CUA in dieser Fortsetzung nicht verfügbar ist. Nur das eigene QA-Fenster aufgenommen. Präferenzen vor Halt restauriert, eigene QA-Instanzen beendet.

- Abschließende Gesamtsuite Runde 61: **909 Tests in 175 Dateien erfolgreich**. Produktionsbuild einschließlich Typecheck erfolgreich; bestehende Hauptbundlegrößenwarnung bleibt. Keine Rust-/Tauri-Änderungen in diesen beiden Runden, deshalb kein neuer Rust-Build/Testlauf erforderlich.
- Nutzerbestätigung vom 4. November 2026: Noch kein Testkonto vorhanden. Echte Auth-Läufe F235–F245 bleiben deshalb offen. Clerk-/Convex-Clientkonfigurationen und kontrollierte automatisierte Auth-Tests ersetzen diese fehlende Laufzeitprüfung nicht. Kein Konto angelegt und keine vorhandene externe Sitzung verändert.


### Vorbereiteter Auth-Gegenlauf nach Bereitstellung eines Testkontos

Voraussetzungen: zugeordnete Clerk-/Convex-Testumgebung und ein dafür bestimmtes Testkonto. Benutzerwechsel benötigt ein zweites Testkonto. Nur eigene temporäre Projekte verwenden; Zugangsdaten weder im Audit noch in Logs ablegen.

1. Frische Sitzung: Anmeldung erfolgreich und absichtlich abgelehnt prüfen; Editorzugriff erst nach bestätigter Backendprüfung, verständlicher Fehler und erneuter Versuch.
2. Profilinitialisierung: erstmaligen Sync und erneuten Start prüfen; kein doppeltes Profil, Fehler/Retry ohne verlorenen Editorzustand.
3. Tokenrefresh: tatsächliche Erneuerung der Sitzung abwarten bzw. den vorgesehenen Testmechanismus nutzen. Dabei Textentwurf, Fokus, aktive Komposition und Enginewerte vorher/nachher vergleichen; keine Tokens protokollieren.
4. Verbindungsverlust: Backendverbindung in der isolierten Testlaufzeit unterbrechen und wiederherstellen. Lokale Eingaben und Projektzustand müssen erhalten bleiben; Status, Retry und wiederhergestellte Verbindung prüfen.
5. Abmelden/Benutzerwechsel: gültige und ungültige Entwürfe sowie Abbrechen/Speichern prüfen; nach neuem Benutzer keine Daten oder verspäteten Antworten der vorherigen Sitzung anzeigen.

Alle fünf Schritte sind vorbereitet, aber mangels Testkonto **nicht ausgeführt**. Die übrigen lokalen Prüfungen behalten ihre dokumentierten Ergebnisse.
