# Evidenzregister

Abruf und Inhaltsprüfung: **14.11.2026**. Alle unten verwendeten URLs wurden geöffnet; reine Suchtreffer sind keine Belege. Keine privaten Daten, .env oder Nutzerdokumente verwendet. Paraphrasen; keine Übernahme von Benutzernamen erforderlich.

## Methode und Grenzen

Gezielte Problemsuche, keine repräsentative Stichprobe. Produktspektrum: After Effects/AME, Shotcut, Kdenlive, Olive, Friction; Cavalry als Funktionsgegenprobe. Unabhängige Threads zählen stärker als Antworten im selben Thread. Status „offen“ auf einem Forum ist kein Nachweis, dass die aktuelle Software denselben Bug hat. Relative Reddit-Datumsanzeigen sind nicht zuverlässig genug für erfundene Tagesdaten; wo kein absolutes Datum lesbar war, wird dies offengelegt. Stärke: **B** = konkrete Aufgabe mit Ablauf/Version oder mehreren unabhängigen Berichten; **C** = einzelner Wunsch/unklare Reproduktion; **D** = historische Randbeobachtung. **A** würde reproduzierte eigene Tests plus aktuelle unabhängige Bestätigung verlangen; keine Quelle erreicht A.

## Verwendete Primärquellen

| ID | Produkt / Datum | Aufgabe und konkrete Beobachtung | Status / Aktualität | Stärke |
|---|---|---|---|---|
| S01 | AE · 2023, Tagesdatum nicht extrahiert; Antworten später | Agenturprojekt mit verzweigten Medienordnern übernehmen. Einzeln ersetzen kostet Zeit; Sammelkopien passen nicht immer zur gemeinsamen Assetstruktur. Eine Gegenantwort meldet mit Collect Files kaum Probleme. [Thread](https://www.reddit.com/r/AfterEffects/comments/17a6xwp/quickly_link_lots_of_missing_files/) | Historisch, weitere Kommentare sichtbar; aktuelle AE-Reproduktion fehlt | B für Aufgabe, C für behaupteten Produktmangel |
| S02 | AE · **07.07.2025** | Projekt auf anderem Rechner öffnen: Medien und Fonts fehlen. Antworten erklären Sammeln und Abhängigkeitenberichte. [Community](https://community.adobe.com/questions-529/adobe-after-effects-60247) | Beantwortete Supportfrage; wiederkehrende Bedien-/Übergabeaufgabe, kein bestätigter Bug | B zusammen mit S01 |
| S03 | Shotcut · **06.12.2023**, Version 23.11.29 in Antwort | Nach Entfernen eines Timelineclips erscheint weiter eine Fehlend-Warnung. Autor löst es am Ende durch Entfernen des richtigen konvertierten Playlist-Assets. [Thread](https://forum.shotcut.org/t/how-do-i-stop-removed-files-from-coming-up-as-missing/41846) | Gelöster Bedienfall; widerspricht pauschaler Bugdiagnose | B für fehlenden Verwendungskontext |
| S04 | AE/AME · **23.04.2021** | Etwa 25 datengetriebene Varianten täglich: AE-Vorschau hat richtige Texte, AME-Ausgabe teils Platzhalter. Wiederexport verhält sich laut Bericht uneinheitlich. [Community](https://community.adobe.com/questions-529/csv-data-driven-animation-templates-randomly-not-updating-text-when-exporting-in-ame-37670) | Alter, geschlossener Thread; kein Nachweis für aktuelle AE-Version | B für Schadensbild, C für heutige Häufigkeit |
| S05 | AE · 2023, Tagesdatum nicht extrahiert | Mehrere Videos aus CSV-Zeilen rendern, statt nur Textfelder an Spalten zu binden. Autor fand CompsFromSpreadsheet als Lösung. [Thread](https://www.reddit.com/r/AfterEffects/comments/11lzcxt/batch_render_in_one_click_through_csv_data/) | Bedarf konkret, Drittanbieter-Lösung vorhanden; kein unbesetzter Markt | B zusammen mit S04 |
| S06 | AE · 2025, Tagesdatum nicht extrahiert | Mehr als 20 Sprach-/Formatversionen. Antwort beschreibt notwendiges manuelles Repositionieren von Logo, Text und Bildausschnitt. Ausgangsautor erkundet selbst ein mögliches Tool. [Thread](https://www.reddit.com/r/AfterEffects/comments/1ly48he/how_do_you_handle_multiversion_projects_socials/) | Selbstselektion/Toolinteresse; nicht als unabhängige Marktumfrage zählen | C; wichtiges Gegenargument zu Auto-Reframe |
| S07 | AE aerender · **20.03.2024**, AE 23.6.2, Windows 10/Deadline | Renderfarm nutzt Ersatzfont trotz richtigem Font in der GUI. TTF→OTF war berichteter Workaround. [Bugbericht](https://community.adobe.com/bug-reports-528/after-effects-2023-render-aerender-exe-ttf-files-not-working-on-render-1217077) | Einzelner konkreter Bericht, kein bestätigter aktueller Fixstatus | B für Unterschied Vorschau/Renderumgebung; Übertragbarkeit auf lokale l8engine begrenzt |
| S08 | Kdenlive · **31.08.2026**, 26.08.0, Arch Linux | Öffnen meldet reparierte/entfernte Audio-Mixe, danach verschobene Clips und Asynchronität; Speichern macht Zustand dauerhaft. [KDE Discuss](https://discuss.kde.org/t/missing-mix-found-and-resized-removed-error-on-project-open-breaks-audio-sync/49835) | Aktueller konkreter Einzelbericht; keine eigene Reproduktion | B für Reversibilität/Öffnungsbericht, keine l8editor-Bugbehauptung |
| S09 | Olive · **03.02.2019**, Alpha 676a795 | Proxyerzeugung liefert laut Autor keine Dateien und keinen sichtbaren Job-/Logstatus. [Issue #416](https://github.com/olive-editor/olive/issues/416) | Sehr alt; am 05.02.2019 als erledigt geschlossen. Maintainer erklärt aktualisierten Windows-Build und rudimentären Viewerindikator; nur historisches UX-Signal | D; niedrige Priorität |
| S10 | Friction · **15.01.2024**, Fortsetzung **07.–28.06.2026** | Wunsch nach Lottie für Web-Motion. 2026 werden Testbuilds/PR #775 genannt; überflüssige Keys werden gemeldet und laut Antwort gefixt. Behauptung, Sub-path gehe nicht in SVG, wird später korrigiert. [Discussion #114](https://github.com/orgs/friction2d/discussions/114) | Aktiver Verlauf widerlegt „Lottie fehlt bis heute“; Releasezustand nicht gesondert geprüft | C für Exporttransparenz, kein Argument für neuen l8editor-Exporter |
| S11 | AE · 2024, Tagesdatum nicht extrahiert | Nach zwei Stunden verworfener gestalterischer Richtung früheren Zustand finden; vorhandene Autosaves passen nicht. [Thread](https://www.reddit.com/r/AfterEffects/comments/1bkpgiw/urgent_help_with_recovering_old_version_of_a/) | Einzelbericht; Save Incremental als vorhandene Alternative genannt | C für benannte Meilensteine |
| S12 | Shotcut · **05.01.2026**, Antwort 16.02.2026 | Nach einer Audioanpassung scheitert der Export sofort oder nach etwa 20 Prozent; Neuinstallation und Treiberupdate helfen laut Autor nicht. Diskussion identifiziert fehlenden Speicherplatz als wahrscheinliche Ursache; vorhandener Speicherwarnhinweis kann dauerhaft ignoriert werden. [Thread](https://forum.shotcut.org/t/shotcut-failing-to-export-no-matter-what-i-do/50813) | Aktueller konkreter Fall; Warnung existiert bereits | B für handlungsfähige Diagnose, keine Behauptung „Shotcut prüft nichts“ |

## Funktionsgegenproben / offizielle Dokumentation

| ID | Geprüfte Quelle | Fakt / Auswirkung auf Konzept |
|---|---|---|
| D01 | [Adobe: Planning and setup](https://helpx.adobe.com/after-effects/desktop/get-started/planning-and-setup/planning-setup.html), ohne gesichert extrahiertes Änderungsdatum | Relative/ursprüngliche Pfade werden gesucht, Collect Files wird empfohlen. Medienverwaltung ist etablierter Standard, Differenzierung nur über sichere verständliche Zuordnung. |
| D02 | [Cavalry: Spreadsheet](https://cavalry.studio/docs/nodes/utilities/spreadsheet/), Abruf 14.11.2026 | Spreadsheet-Node und Dynamic Rendering existieren. CSV allein ist kein Alleinstellungsmerkmal. |
| D03 | [Cavalry: Formatted String Generator](https://cavalry.studio/docs/nodes/utilities/string-generator/formatted-string-generator/), Abruf 14.11.2026 | Dynamischer Index kann eindeutige Rendernamen erzeugen. l8editor-Konzept muss Datenbindung, Sichtprüfung und nachvollziehbare Renderstände zusammenbringen. |

## Zweite Runde: Annahmen gezielt angegriffen

1. **„Relink ist neu.“ Falsch.** Lokaler Engine-Code besitzt bereits dryRun, Eindeutigkeitsregeln und atomare Anwendung; S01/D01 zeigen auch vorhandene Konkurrenzlösungen. Kandidat wird zum Frontend-Workflow, nicht neuem Suchalgorithmus.
2. **„Jede fehlende Datei muss jeden Export blockieren.“ Nicht belegt.** S03 endet als gelöster Playlistfall. Konzept trennt Projektinventar, tatsächliche Verwendung und Unsicherheit. Keine automatische Löschung ungenutzter Assets.
3. **„Datenvarianten differenzieren von allein.“ Falsch.** D02/D03 und S05 belegen bestehende Werkzeuge. Nutzenhypothese ist lokales, eingefrorenes Datenpaket + Prüfung pro Zeile; noch unvalidiert.
4. **„Vorabprüfung garantiert Ausgabe.“ Falsch.** S07 betrifft eine andere Renderumgebung; die l8engine teilt zwar mehr Infrastruktur, aber zeitabhängige Expressions und Decoderfehler bleiben. Prüfung erhält Gültigkeitsbereich und Revisionsbindung.
5. **„Alle Formatvarianten lassen sich automatisch umbauen.“ Zu breit.** S06 beschreibt redaktionelle Handarbeit. MVP bleibt Text in einem festgelegten Format; Überlauf wird markiert, nicht automatisch verkleinert.
6. **„Mehr Exportformate sind der beste nächste Schritt.“ Schwach.** S10 enthält Korrekturen und laufende Implementierung. Bestehendes l8editor-Lottie-Backend prüfen/erklären, keinen weiteren Exporter planen.

## Nicht als Evidenz verwendet

- `https://helpx.adobe.com/after-effects/using/collect-files.html`: Öffnen ergab 404; durch D01 ersetzt.
- `https://docs.cavalry.scenegroup.co/tech-info/working-with-data/`: Toolzugriff gescheitert; durch D02/D03 ersetzt.
- Einzelne Suchtreffer zu Cloudkonflikten ohne passenden Primärbeleg: nicht zur Marktbestätigung verwendet.
- Reviews/SEO-Artikel nicht nötig, weil originale Problemberichte und Herstellerdokumentation vorlagen.
