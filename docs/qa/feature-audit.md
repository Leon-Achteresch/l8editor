# Solo-Audit: vollständiges Feature- und Edge-Case-Inventar

Stand: 2. November 2026. Ab diesem Auftrag keine Delegation. Vorhandene Änderungen und frühere Ergebnisse sind Ausgangsmaterial, kein Nachweis für die neue Prüfung.

## Prüfmaßstab

Für jede Zeile: normaler Ablauf, leere/ungültige Eingabe, Grenzwert, Abbruch, Wiederholung, Fehlerbehandlung, Undo/Redo soweit sinnvoll, Tastatur und Anfänger-Verständlichkeit. Status **offen** bedeutet ausdrücklich nicht geprüft. **Code** ist ein Codebefund; **Test** ein ausgeführter automatisierter Fall; **Nativ** ein ausgeführter Desktop-Ablauf; **Visuell** eine betrachtete aktuelle Aufnahme. Ein grüner Unit-Test bestätigt keine manuell ungetestete Oberfläche.

Funktionen bekommen einen eindeutigen Ort. Zusätzliche Tiefe über benannte Menüs/Popups. Shortcuts sind alternative Eingabewege, keine zweite sichtbare Oberfläche. Unterschiedliche Darstellungen derselben Daten werden auf wirklichen Nutzen geprüft.

## Ablauf

- [x] Featurebereiche und einzelne Prüfpunkte aufschreiben.
- [x] Vollständige Testsuite und Typecheck als Ausgangsbasis ausführen.
- [ ] Je Bereich Code, vorhandene Tests und native Bedienung prüfen.
- [ ] Bugs mit reproduzierbarem Fall und Schweregrad erfassen.
- [ ] Unklare Bedienung und Doppelungen erfassen.
- [ ] Befunde einzeln korrigieren und Regressionen ergänzen.
- [ ] Gesamtsuite, Build, native Abläufe und Screenshots abschließend prüfen.

## Einzelprüfpunkte

### Start und Projektübersicht

Quellbereiche: `welcome,overview`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F001 | Erststart | offen | — |
| F002 | Neues Projekt | offen | — |
| F003 | Demo | offen | — |
| F004 | Projektübersicht öffnen/schließen | offen | — |
| F005 | Letzte Projekte öffnen | offen | — |
| F006 | Fehlende zuletzt verwendete Datei | offen | — |
| F007 | Kompositionskarten | offen | — |
| F008 | Leeres Projekt | offen | — |
| F009 | Ungespeicherte Änderungen beim Wechsel | offen | — |

### Dateien und Medien

Quellbereiche: `project,desktop/lib/file-dialogs`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F010 | Projekt öffnen | offen | — |
| F011 | Speichern | offen | — |
| F012 | Speichern unter | offen | — |
| F013 | Import Einzeldatei | offen | — |
| F014 | Mehrfachimport | offen | — |
| F015 | Dialog abbrechen | offen | — |
| F016 | Ungültiger Pfad | offen | — |
| F017 | Unicode und Leerzeichen | offen | — |
| F018 | Nicht lesbare Datei | offen | — |
| F019 | Nicht unterstütztes Medium | offen | — |
| F020 | Drag-and-drop | offen | — |
| F021 | Dateikonflikt | offen | — |

### Projektpanel

Quellbereiche: `project`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F022 | Ordner auf/zu | offen | — |
| F023 | Verschachtelte Ordner | offen | — |
| F024 | Suche | offen | — |
| F025 | Suche ohne Treffer | offen | — |
| F026 | Komposition per Doppelklick | Test | ProjectWorkspace: Suche und Doppelklick |
| F027 | Komposition per Enter | Test | ProjectWorkspace: Enter öffnet verschachtelte Komposition |
| F028 | Vorschau/Thumbnail | offen | — |
| F029 | Fehlerhaftes Thumbnail | offen | — |
| F030 | Auswahl bei laufendem Befehl | Test | Lokale Suche/Auswahl erlaubt; mutationsabhängige Aktionen gesperrt |
| F031 | Projekt ohne aktive Komposition | offen | — |

### Komposition

Quellbereiche: `composition`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F032 | Anlegen | offen | — |
| F033 | Formatpresets | offen | — |
| F034 | Breite/Höhe | Teilprüfung: Test + Nativ | 3 px abgelehnt; bisherige Engine-Breite bleibt erhalten |
| F035 | Framerate inkl. NTSC | offen | — |
| F036 | Dauer | offen | — |
| F037 | Name | Teilprüfung: Test + Nativ | Runde 2: Unicode-Name speichern und Undo; Feld bleibt gemountet |
| F038 | Ungültige/leere Zahlen | offen | — |
| F039 | Dauer unter einem Frame | offen | — |
| F040 | Übernehmen | Teilprüfung: Test + Nativ | Runde 2: mehrfacher Submit gesperrt; fremde verspätete Antwort ignoriert |
| F041 | Abbrechen | offen | — |
| F042 | Wechsel A/B/A | offen | — |
| F043 | Letzte Komposition schließen | Nativ | ux-qa: Projektpanel bleibt gemountet |

### Arbeitsbereich und Navigation

Quellbereiche: `shell,layout`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F044 | Panelnavigation | offen | — |
| F045 | Panelgrößen | offen | — |
| F046 | Gespeichertes Layout | offen | — |
| F047 | Kaputte gespeicherte Daten | offen | — |
| F048 | Kleine Fenster | offen | — |
| F049 | Fenster maximieren | offen | — |
| F050 | Einstellungen und zurück | offen | — |
| F051 | Unbekannte Route | offen | — |
| F052 | Header-Überlauf | offen | — |

### Befehle und Tastatur

Quellbereiche: `shortcuts,command`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F053 | Befehlssuche | offen | — |
| F054 | Suche ohne Treffer | offen | — |
| F055 | Deaktivierter Befehl | Teilprüfung: Test | Runde 2: Palette respektiert Busy und deaktiviertes comp.new |
| F056 | Unbekannter Befehl | offen | — |
| F057 | Tab-Fokus | offen | — |
| F058 | Escape | offen | — |
| F059 | Fokus in Eingabefeld | offen | — |
| F060 | Fokus in Popup | offen | — |
| F061 | Panelscope | Test | Runde 2: Fokus im/außerhalb Panel; Standard-Fallback bleibt verfügbar |
| F062 | Doppelte Tastenkürzel | Test | Runde 2: Panel/globaler Fallback und explizites V ohne Doppelaktion |
| F063 | Schnelle Tastaturwiederholung | offen | — |
| F064 | Cmd/Strg+F | offen | — |

### Ebenen erstellen und auswählen

Quellbereiche: `LayerCreationMenu,timeline`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F065 | Text | offen | — |
| F066 | Form | offen | — |
| F067 | Farbfläche | offen | — |
| F068 | Null | offen | — |
| F069 | Kamera | offen | — |
| F070 | Licht | offen | — |
| F071 | Einzelauswahl | offen | — |
| F072 | Mehrfachauswahl | offen | — |
| F073 | Bereichsauswahl | offen | — |
| F074 | Gesperrte Ebene | offen | — |
| F075 | Auswahl aufheben | offen | — |

### Ebenenschalter und Beziehungen

Quellbereiche: `TimelineSwitches,TimelineLayerRow`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F076 | Sichtbarkeit | offen | — |
| F077 | Audio | offen | — |
| F078 | Solo | offen | — |
| F079 | Sperre | offen | — |
| F080 | Shy | offen | — |
| F081 | Qualität | offen | — |
| F082 | Effekte | offen | — |
| F083 | Frame Blend | offen | — |
| F084 | Motion Blur | offen | — |
| F085 | Adjustment | offen | — |
| F086 | 3D | offen | — |
| F087 | Parent | offen | — |
| F088 | Ungültige Parent-Beziehung | offen | — |
| F089 | Blend-Modus | offen | — |
| F090 | Alt-Isolation | offen | — |

### Timeline und Zeit

Quellbereiche: `timeline`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F091 | Ebenenansicht | offen | — |
| F092 | Spuransicht | offen | — |
| F093 | Ebenensuche | offen | — |
| F094 | Keine Treffer | offen | — |
| F095 | Zoomgrenzen | offen | — |
| F096 | Zoom nach Reiterwechsel | Nativ | ux-qa: Zoom bleibt 2 |
| F097 | Timecode | offen | — |
| F098 | Frame vor/zurück | offen | — |
| F099 | Anfang/Ende | offen | — |
| F100 | Scrub schnell | offen | — |
| F101 | Scrub abbrechen | offen | — |
| F102 | Drag außerhalb | offen | — |
| F103 | Arbeitsbereich Anfang/Ende | offen | — |
| F104 | Sehr kurze Komposition | offen | — |

### Trimmen und Schneiden

Quellbereiche: `use-layer-bar,use-timeline-cut`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F105 | Verschieben | offen | — |
| F106 | Trim In | offen | — |
| F107 | Trim Out | offen | — |
| F108 | Ein-Frame-Grenze | offen | — |
| F109 | Gesperrter Clip | offen | — |
| F110 | Tastaturverschieben | offen | — |
| F111 | Schnittmodus | offen | — |
| F112 | Schnitt am Rand | offen | — |
| F113 | Wiederholte Schnitte | offen | — |
| F114 | Fehlgeschlagener Schnitt | offen | — |
| F115 | Pending-Drag | offen | — |
| F116 | Undo/Redo nach Schnitt | offen | — |

### Viewer

Quellbereiche: `viewer`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F117 | Einpassen | offen | — |
| F118 | Zoom min/max | offen | — |
| F119 | Pan | offen | — |
| F120 | Raster | offen | — |
| F121 | Snapping | offen | — |
| F122 | Auswahlrahmen | offen | — |
| F123 | Verschieben | offen | — |
| F124 | Skalieren | offen | — |
| F125 | Drehen | offen | — |
| F126 | Shift-Einschränkung | offen | — |
| F127 | Alt | offen | — |
| F128 | Escape | offen | — |
| F129 | Text erstellen/bearbeiten | offen | — |
| F130 | Form erstellen | offen | — |
| F131 | Kein Frame | offen | — |
| F132 | Renderfehler | offen | — |
| F133 | Kompositionswechsel | offen | — |

### Tracking

Quellbereiche: `tracking`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F134 | Quellvideo wählen | offen | — |
| F135 | Zielebene wählen | offen | — |
| F136 | Punkt wählen | offen | — |
| F137 | Track-Bereich | offen | — |
| F138 | Ungültige Quelle | offen | — |
| F139 | Gesperrtes Ziel | offen | — |
| F140 | Abbruch | offen | — |
| F141 | Fehler | offen | — |
| F142 | Undo | offen | — |

### Eigenschaften

Quellbereiche: `property`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F143 | Skalar | offen | — |
| F144 | Vektor X/Y/Z | offen | — |
| F145 | Farbe RGBA | offen | — |
| F146 | Boolean | offen | — |
| F147 | Enum | offen | — |
| F148 | Komplexer Wert | offen | — |
| F149 | Unvollständige Zahl | offen | — |
| F150 | Enter | offen | — |
| F151 | Blur | offen | — |
| F152 | Escape | offen | — |
| F153 | Fehlgeschlagene Übernahme | offen | — |
| F154 | Fokus nach Update | offen | — |
| F155 | Undo | offen | — |
| F156 | Seek | offen | — |
| F157 | Gesperrte Ebene | offen | — |
| F158 | Property-Filter | offen | — |

### Keyframes

Quellbereiche: `keyframe,TimelineProperty`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F159 | Key setzen | offen | — |
| F160 | Key aktualisieren | offen | — |
| F161 | Zum Key springen | offen | — |
| F162 | Key löschen | offen | — |
| F163 | Mehrfachauswahl | offen | — |
| F164 | Easy Ease | offen | — |
| F165 | Ease In/Out | offen | — |
| F166 | Gestretchte Ebene | offen | — |
| F167 | Negatives Stretch | offen | — |
| F168 | Key außerhalb Komposition | offen | — |
| F169 | Animierte Eigenschaften anzeigen | offen | — |

### Effekte und Bibliothek

Quellbereiche: `effects`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F170 | Suche | offen | — |
| F171 | Kategorien | offen | — |
| F172 | Favoriten | offen | — |
| F173 | Zuletzt verwendet | offen | — |
| F174 | Effekt anwenden | offen | — |
| F175 | Preset anwenden | offen | — |
| F176 | Effekt entfernen | offen | — |
| F177 | Keine Auswahl | offen | — |
| F178 | Nicht unterstützter Effekt | offen | — |
| F179 | Bibliotheksfehler | offen | — |
| F180 | Doppelklick | offen | — |
| F181 | Details | offen | — |

### Animationsvorlagen

Quellbereiche: `animation`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F182 | Einblenden | offen | — |
| F183 | Ausblenden | offen | — |
| F184 | Vier Presets | offen | — |
| F185 | Dauer | offen | — |
| F186 | Abspielkopf nahe Ende | offen | — |
| F187 | Bestehende Animation | offen | — |
| F188 | Gesperrte Ebene | offen | — |
| F189 | Fehler | offen | — |
| F190 | Undo | offen | — |
| F191 | Reduzierte Bewegung | offen | — |

### Wiedergabe

Quellbereiche: `playback,use-playback`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F192 | Play | offen | — |
| F193 | Pause | offen | — |
| F194 | Space | offen | — |
| F195 | Numpad-Varianten | offen | — |
| F196 | Escape | offen | — |
| F197 | Wiederholen | offen | — |
| F198 | Vorschaubereich | offen | — |
| F199 | Abspielen ab | offen | — |
| F200 | Auflösung | Teilprüfung: Test + Nativ | Halb sowie benutzerdefinierte Faktoren 1 und 40 |
| F201 | Cache-Wiederverwendung | offen | — |
| F202 | Cache nach Edit | offen | — |
| F203 | Cache nach Save | offen | — |
| F204 | Abbruch bei Vorbereitung | offen | — |
| F205 | Hintergrundfenster | offen | — |
| F206 | Fehlerhafter Cache | offen | — |
| F207 | Speichergrenze | offen | — |

### Export und Renderliste

Quellbereiche: `export,RenderQueue`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F208 | Komposition wählen | offen | — |
| F209 | Ordner wählen | offen | — |
| F210 | Dateiname | offen | — |
| F211 | Jedes Format einzeln | offen | — |
| F212 | Mehrere Formate | offen | — |
| F213 | Kein Format | offen | — |
| F214 | Ungültiger Name | offen | — |
| F215 | Konflikt/Überschreiben | offen | — |
| F216 | Erweiterte Optionen | offen | — |
| F217 | Hintergrundexport | offen | — |
| F218 | Fortschritt | offen | — |
| F219 | Abbruch | offen | — |
| F220 | Wiederholen | offen | — |
| F221 | Fehler | offen | — |
| F222 | Renderliste leer | offen | — |
| F223 | Projektwechsel während Export | offen | — |

### Addons / Text Match Cut

Quellbereiche: `addons`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F224 | Launcher | offen | — |
| F225 | Text eingeben | offen | — |
| F226 | Text leer | offen | — |
| F227 | Mehrzeilig/Unicode | offen | — |
| F228 | Presetoptionen | offen | — |
| F229 | Vorschau | offen | — |
| F230 | Vorschaufehler | offen | — |
| F231 | Anwenden | offen | — |
| F232 | Undo | offen | — |
| F233 | Busy | offen | — |
| F234 | Dialog schließen | offen | — |

### Account und Backend

Quellbereiche: `auth,convex`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F235 | Erstlogin | offen | — |
| F236 | Abgelehnter Login | offen | — |
| F237 | Profilinitialisierung | offen | — |
| F238 | Profilfehler | offen | — |
| F239 | Reconnect | offen | — |
| F240 | Tokenrefresh | offen | — |
| F241 | Abmelden | offen | — |
| F242 | Benutzerwechsel | offen | — |
| F243 | Offline | offen | — |
| F244 | Backendfehler | offen | — |
| F245 | Sitzungsprüfung | offen | — |

### Einstellungen und Desktop

Quellbereiche: `preferences,desktop`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F246 | Hell/Dunkel/System | offen | — |
| F247 | Theme speichern | offen | — |
| F248 | Systemstatus | offen | — |
| F249 | Updateprüfung | offen | — |
| F250 | Kein Update | offen | — |
| F251 | Update verfügbar | offen | — |
| F252 | Downloadfehler | offen | — |
| F253 | Installation | offen | — |
| F254 | Neustart mit Dirty-Projekt | offen | — |
| F255 | Native Menüs | offen | — |
| F256 | Fenster schließen | offen | — |
| F257 | Quit abbrechen | offen | — |

### Barrierefreiheit und Konsistenz

Quellbereiche: `interaction,motion`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F258 | Tastatur ohne Maus | offen | — |
| F259 | Tooltip Hover/Fokus | offen | — |
| F260 | Icon-Namen | offen | — |
| F261 | Popup-Fokusrückgabe | offen | — |
| F262 | Dropdown-Tastatur | offen | — |
| F263 | Reduced Motion | offen | — |
| F264 | Kontrast | offen | — |
| F265 | Scroll/Überlagerungen | offen | — |
| F266 | Ladezustand | offen | — |
| F267 | Leerer Zustand | offen | — |
| F268 | Fehlerzustand | offen | — |
| F269 | Keine redundanten Aktionen | Teilprüfung: Test + Visuell | Projektpanel und Vorschau-Popup; andere Bereiche offen |

### Technische Grenzen

Quellbereiche: `engine,queue`.

| ID | Feature / Fall | Status | Nachweis / Befund |
|---|---|---|---|
| F270 | Parallele Befehle | offen | — |
| F271 | Queue nach Fehler | offen | — |
| F272 | Seek-Coalescing | offen | — |
| F273 | Kaputte IPC-Antwort | offen | — |
| F274 | Veraltete Antwort | offen | — |
| F275 | Unmount während Request | offen | — |
| F276 | Fehlende Engine | offen | — |
| F277 | Batch teilweise fehlgeschlagen | offen | — |
| F278 | Resynchronisierung | offen | — |
| F279 | Kein Secret im Fehlertext | offen | — |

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
