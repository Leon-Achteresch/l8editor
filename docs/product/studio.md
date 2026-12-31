# KI-Studio

Eigene Ansicht, in der ein Video nur per Chat entsteht. Vorbilder: Bedienung wie T3 Code (Projekte und Chats links, Gespräch in der Mitte, Ergebnis rechts), Umfang wie Chop (Material rein, Wunsch schreiben, fertiges Video). Von Chop (AGPL-3.0) wird kein Code gelesen oder übernommen.

Der bisherige Editor und der KI-Chat im Editor bleiben unverändert. Beide Ansichten zeigen dasselbe offene Projekt.

## Ansicht

Route `/studio`, Umschalter „Editor | KI-Studio“ in der Kopfleiste. Die App startet weiter im Editor. `Editor` bleibt eingehängt und liefert beiden Ansichten denselben `workspace` (eine Wiedergabe, ein Undo, ein Exportdialog). Auf `/studio` zeigt er statt `EditorPanels` die `StudioPanels`. Der alte Chat-Dock und sein Knopf sind dort ausgeblendet.

| Bereich | Inhalt |
| --- | --- |
| Links, von ganz oben | Umschalter, „Neues Video“, Suche in Titeln und Nachrichten, Sortierung, angeheftete Chats, Projekte mit ihren Chats und deren Subagenten, Zustand je Chat (arbeitet, wartet auf Antwort, ungelesen, Fehler), einklappbar; im Fuß Befehlssuche und Einstellungen |
| Mitte | Titelzeile (Projekt, Chat, Version, Speicherstand, Rückgängig, Verlauf, Export), Gespräch, laufender Arbeitsschritt, Versionen; am Eingabefeld hängen Freigabe, Aufgabenliste und Warteschlange |
| Rechts | Reiter „Video“ (Vorschau, Steuerung, Notizleiste, Spuren-Timeline zum Ein- und Ausblenden) und „Versionen“ (Bilder, führen zur Karte im Gespräch); maximierbar, einklappbar |

Die geteilte Kopfleiste ist im Studio durchsichtig: Die Projektaktionen des Editors rücken per Portal in die Titelzeile, Befehlssuche und Einstellungen in den Fuß der Liste (`shell/lib/studio-frame-store.ts`). Ist die Liste zu, stehen beide wieder oben. Die Kopfzeile jeder Spalte zieht das Fenster. Farben gelten nur unter `:root[data-view=studio]` in `src/brand/tokens.css`, der Editor behält seine.

Strg/Cmd+Umschalt+B wechselt die Ansicht, Strg/Cmd+B blendet die Chatliste ein und aus. Alt+Pfeil hoch oder runter wechselt den Chat, im Eingabefeld nur, solange es leer ist. Tippen in Liste oder Gespräch schreibt ins Eingabefeld. Unter 1100 px Breite deckt die Vorschau das Gespräch auf Wunsch ganz ab. Wartet die KI auf eine Freigabe oder Antwort, gibt ein großes oder verdeckendes Video das Gespräch frei; geht das wegen einer offenen Eingabe oder Tonaufnahme nicht, erscheint ein Hinweis mit „Öffnen“. Ein Projekt öffnet sich nur, wenn der Nutzer in der Liste einen Chat wählt oder eine Variante anlegt: einmal je Wahl und nur, wenn keine KI arbeitet, nichts ungespeichert ist und keine Tonaufnahme läuft. Öffnet jemand anders ein Projekt, folgt der Chat dem Projekt. Passt beides sonst nicht zusammen, zeigt die Vorschau das statt eines fremden Bildes und bietet „Projekt öffnen“ an. Vor dem Wechsel von Ansicht oder Projekt und vor dem Ausblenden der Vorschau werden offene Eingaben übernommen; scheitert das oder läuft eine Tonaufnahme (`useRecordingStore`), bleibt alles, wie es ist. „Problem melden“ öffnet im Studio das Formular ohne KI. Befehle für Bereiche, die es nur im Editor gibt, wechseln dorthin.

Tastenkürzel, die das Video ändern, wirken im Studio nur, wenn die Vorschau genau dieses Projekt zeigt und der Fokus oder der letzte Klick darin liegt. Die Prüfung sitzt in `editorOwnsKeyboard` und gilt damit auch für selbst belegte Tasten. Speichern, Öffnen, Export und Befehlszentrale gehen immer.

Hat ein Projekt mehrere Kompositionen, wählt man sie über dem Bild aus: zuerst die ganzen Videos, darunter die Szenen. Ein Projekt mit nur einem Chat ist in der Liste eine einzige Zeile. Fehlermeldungen liegen im Studio über der Oberfläche und verschieben nichts. Wartet eine Freigabe, während der Editor offen ist, zeigt der Umschalter einen Punkt, dazu kommt ein kurzer Hinweis.

Eingabefeld: Dateien ablegen oder auswählen, Bilder einfügen, `@` für Medien und Ebenen, `#` für Stile, Anbieter, Modell, Denkaufwand, „Erst planen“, Freigabe („Nachfragen“ oder „Selbstständig“), Senden, Stoppen. Während eine Antwort läuft, kommt die nächste Nachricht in die Warteschlange; sie lässt sich ändern, löschen und vorziehen („Jetzt senden“ stoppt die laufende Antwort).

Sprechen statt tippen: Das Mikrofon im Eingabefeld oder Strg/Cmd+Umschalt+O hört sofort zu, höchstens fünf Minuten. „Senden“ (Enter) erkennt den Text und schickt ihn ab, „Text“ (oder noch einmal das Kürzel) legt ihn zum Ändern ins Feld, Escape verwirft. Wer das Kürzel gedrückt hält, sendet beim Loslassen; ist das Mikrofon da noch nicht offen, bricht es ab. Vorhandener Text und Anhänge bleiben, das Gesprochene kommt dahinter. Wechselt man Chat oder Ansicht, endet die Aufnahme und der Text wartet im Feld ihres Chats. Lässt sich eine Nachricht gerade nicht senden, etwa weil eine Zustimmung fehlt, bleibt der Text im Feld. Läuft eine Antwort, kommt die Nachricht in die Warteschlange; eine Spracheingabe zählt nicht als Tonaufnahme (`useRecordingStore`). Fehlt das Sprachmodell, erscheint die Karte zum Laden, danach geht es mit derselben Aufnahme weiter. Eine wartende oder nicht erkannte Aufnahme bleibt in ihrem Chat, auch wenn man in einem anderen spricht. War nur Rauschen zu hören, sagt die Leiste „Nichts gehört“, statt Text zu erfinden. Code: `src/features/studio/voice/`.

Ein neuer Chat stellt das Eingabefeld in die Mitte, darunter sechs Startpunkte vom Text-Video bis zur 3D-Szene. Ihre Punktbilder (`shell/StudioHalftone.tsx`) zeichnet der Code aus den Design-Tokens, sie bewegen sich nur unter dem Zeiger oder Fokus. Mit der ersten Nachricht rückt das Feld nach unten. Aufgaben und Warteschlange sitzen als eine Ablage direkt auf dem Eingabefeld.

Mehrere Chats arbeiten zugleich, siehe [studio-threads.md](studio-threads.md). Eine Antwort läuft in der Engine der App (`run`), weitere im Hintergrund mit eigener Engine (`background`), höchstens drei zusammen und nie zwei im selben Projekt. Im Hintergrund läuft eine Nachricht nur, wenn die App gerade für einen anderen Chat arbeitet, ihr Projekt ein anderes ist und `studio_capacity` es erlaubt; sonst wartet sie. Freigaben, Rückfragen, Notizen und die Zustimmung zum Anbieter gehören immer zu ihrem Chat. Alter KI-Chat und Studio laufen nie gleichzeitig in der App (`useAiActivityStore`).

Zwei Chats passen nebeneinander („Daneben öffnen“ im Menü der Zeile oder an der Karte eines Subagenten). Notizen, Sprache, Kürzel und Vorschau gelten für den Chat mit Fokus. Den Fokus wechselt ein Klick oder Tab in die andere Hälfte; das Projekt öffnet sich dabei nach denselben Regeln wie bei einer Wahl in der Liste.

Die Liste kennt Mehrfachauswahl (Umschalt, Strg/Cmd, Strg/Cmd+Leertaste), Ziehen für angeheftete Chats und Projekte (oder Alt+Umschalt+Pfeil) und ein Kontextmenü je Zeile. F2 benennt um, Entf löscht mit acht Sekunden Rückgängig, Alt+1 bis Alt+9 springt zu einem Chat. Subagenten hängen eingerückt unter ihrem Chat; im Gespräch steht je Subagent eine Zeile mit letztem Bild, Schritt und Dauer.

Skills verwaltet ein Dialog am Eingabefeld (`skills/`), dort sucht man auch im Web; `/` wählt einen für die Nachricht. Schriftdateien im Eingabefeld gehen in den Ordner `Schriften` des Projekts, nicht in die Medien. Schrift, Größe und Schrift für Code des Studios stehen unter Einstellungen, Darstellung. Die Schriftgrößen des Studios folgen der Grundgröße (Vorgabe 14 px) unter `:root[data-view=studio]`; Vorschau und Editor behalten ihre.

## Ablauf einer Nachricht

1. Ungespeicherte Arbeit wie bisher schützen. Bei „Abbrechen“ kommt die Nachricht zurück ins Eingabefeld, es entsteht kein Ordner. Ohne Projekt danach `studio_project_create`, `file.newProject`, `file.saveAs`, sonst `file.open`; am Ende meldet die Oberfläche `engine:changed`.
2. Abgelegte Dateien importiert die App (`file.import`), nicht die KI. Die KI bekommt Element-Nummern, nie Rechte auf fremde Ordner.
3. `ai_agent` mit `studio`. Die Nutzernachricht enthält zuerst einen Textblock mit dem Kontext, danach Bilder und Text.
4. Nach der Antwort `studio_version_create`: speichert das Projekt und legt eine Version an, wenn sich etwas geändert hat.

Nachrichten in der Warteschlange tragen ihren Zustand (`planned`, `running`, `stopped`, `failed`) und werden sofort gespeichert. Der Kontextblock entsteht erst, wenn die Nachricht läuft, damit Element- und Ebenen-Nummern stimmen. Fehlt eine Komposition oder Ebene, geht die Notiz mit einem Hinweis mit. „Jetzt senden“ stoppt die laufende Antwort, sichert ihren Stand als Version und startet dann die neue Nachricht. Während einer Antwort wird der Verlauf alle paar Sekunden gespeichert; nach einem Neustart steht der Chat auf „unterbrochen“ und lässt sich fortsetzen. Wechselt während einer Antwort das offene Projekt, hält das Studio sie an. „Stoppen“ hält nur an, was davor schon wartete. Während einer Tonaufnahme (`useRecordingStore`) startet keine Nachricht, Zurückholen und Varianten werden abgelehnt; danach geht es von selbst weiter. Neue Chats haben je Projekt einen eigenen Entwurf.

Kann die App Dateien nicht lesen, importiert sie die guten, nennt jede andere mit Namen und Grund und bietet „Ohne diese Dateien senden“ an. Fehlt die Projektdatei, wählt der Nutzer sie neu (gilt für alle Chats des Projekts) oder macht mit der letzten Version als Variante weiter. Wird ein neues Video vor der ersten Antwort gestoppt, liegen Text und Dateien wieder unter „Neues Video“.

Jede Nachricht trägt den Anbieter, der beim Absenden zu sehen war (`queue[].provider`: Anbieter, Modell, Adresse, Empfänger), und geht nur an ihn. Solange Anbieter, Modell oder Adresse noch laden, lässt sich nichts senden. Direkt vor `ai_agent` prüft das Studio den Anbieter über `ai_profiles` erneut; weicht etwas ab oder ist es nicht prüfbar, geht nichts hinaus. `studio.address` nennt Rust die erwartete Adresse. „Fortsetzen“, „Jetzt senden“ und „Erneut versuchen“ nehmen den gerade gezeigten Anbieter, aber nie still einen Online-Anbieter für eine Nachricht, die für das Gerät geschrieben wurde.

Jede Antwort merkt sich ihren Empfänger und ihren Bereich (`answers[].recipient`, `null` = auf dem Gerät; `from`, `end`). Bevor ein Online-Anbieter das Gespräch bekommt, fragt das Studio, sobald darin etwas auf dem Gerät blieb, das neuer ist als die letzte Zustimmung für genau diesen Anbieter. Die Zustimmung gilt bis zur Stelle im Verlauf, an der sie gegeben wurde. Was sich keinem Anbieter zuordnen lässt, zählt als privat.

Freigaben kommen wie bisher über `ai:confirm`. Läuft das Studio (`useAiActivityStore`), zeigt sie das Gespräch statt des Dialogs; Anfragen mit `origin: "mcp"` bleiben beim Dialog. `ask_user` ist eine Karte wie `draft_issue`: Der Aufruf beendet die Antwort ohne Ergebnis, die Antwort des Nutzers kommt als `tool_result` in der nächsten Nachricht.

Kontextblock: erste Zeile `Studio-Kontext:`, darunter JSON vom Typ `StudioContext`. Die Oberfläche zeigt daraus Kärtchen und nie den Rohtext.

## Rust-Befehle

Befehle und Werkzeuge für mehrere Chats, Subagenten, Skills und Schriften: [studio-threads.md](studio-threads.md).

Daten unter `<App-Datenordner>/studio/`. Zeiten in Millisekunden seit 1970, JSON in camelCase, Typen in `src/features/studio/types/`.

| Befehl | Parameter | Ergebnis |
| --- | --- | --- |
| `studio_projects` | – | `StudioProject[]`, neueste zuerst; Chats ohne Projekt unter `path: null` |
| `studio_thread_load` | `id` | `StudioThread` |
| `studio_thread_save` | `thread` | – ; Bilder im Verlauf werden wie bei `ai_transcript_save` entfernt, Bilder in `queue` bleiben; `answers` (Dauer je Antwort) und `queue` unverändert speichern und beim Laden zurückgeben |
| `studio_thread_update` | `id, patch {title?, archived?, unread?, project?, pinned?, order?}` | `StudioThreadMeta` |
| `studio_thread_delete` | `id` | – ; löscht Chat und Versionen, nie das Projekt oder Medien |
| `studio_project_create` | `name` | `{path}`; neuer Ordner `Videos/L8 Studio/<Name>/`, bei Gleichstand „Name 2“ |
| `studio_version_create` | `thread, end` | `StudioVersion` oder `null`, wenn sich nichts geändert hat oder es noch keine Komposition gibt |
| `studio_version_current` | `thread` | `string` oder `null`; Nummer (`id`) der neuesten Version, deren Inhalt dem offenen Projekt gleicht. Liest nur, Fehler bei anderem offenen Projekt. Die Karte zeigt danach „Aktueller Stand“ oder „Seitdem von Hand geändert“ |
| `studio_version_restore` | `thread, version` | `StudioVersion` der Sicherung vor dem Zurücksetzen; öffnet das Projekt neu und meldet `engine:changed`. Ändert sich das Projekt währenddessen, bleibt alles, wie es ist, und der Fehler sagt es |
| `studio_thread_fork` | `thread, version, title` | `StudioThread` mit eigener Projektdatei im selben Ordner |
| `studio_media_check` | `paths` | `[{path, problem}]`, ein Eintrag je Pfad in derselben Reihenfolge. `problem` ist `missing`, `empty`, `damaged`, `unsupported`, `locked` (ein anderes Programm hält die Datei) oder `null`. Gedacht für Dateien, die `file.import` ablehnt |
| `studio_styles` | – | `StudioStyle[]`, mitgelieferte und eigene |
| `studio_style_save` | `style` | `StudioStyle` |
| `studio_style_delete` | `id` | – ; mitgelieferte bleiben |
| `studio_dictation` | Rohkörper WAV (16 kHz, Mono, höchstens 5 Minuten), Kopfzeilen `x-dictation-id` und `x-dictation-language` | `string`, leer ohne Sprache; Fehler `speech-model-missing`, wenn das Modell fehlt. Der Ton geht aus dem Arbeitsspeicher direkt ans Modell: keine Datei, kein Projekt. Die Sprache wird erkannt; bei kurzen Aufnahmen (unter 8 Sekunden) in einer anderen Sprache als Englisch gilt die der App. `ai_cancel` mit der Kennung bricht ab |
| `studio_dictation_prepare` | – | – ; lädt das Sprachmodell, sobald die Aufnahme beginnt. Bei weniger als 3 GB freiem Arbeitsspeicher oder laufendem Export geschieht nichts, dann lädt es erst die Erkennung. Das Modell gibt es nur einmal, auch `speech.transcribe` nutzt es. Es bleibt drei Minuten nach der letzten Erkennung geladen und weicht, sobald ein Export startet oder weniger als 1,5 GB frei sind |

Version 0 ist der unberührte Stand: Bevor die KI in einem Chat zum ersten Mal etwas an einem Projekt mit Komposition ändert, speichert Rust ihn; gelingt das nicht, ändert die KI nichts. `end` zählt die Bitte mit, die Karte steht also bei der ersten Antwort. Sie kommt nur in `versions` von `studio_thread_load`, nicht als Ergebnis von `studio_version_create`. Eine Variante davon beginnt vor der Bitte.

Auch vor jeder späteren Antwort hält Rust den offenen Stand fest, bevor die KI zum ersten Mal etwas ändert, wenn er keiner Version entspricht: Änderungen von Hand oder eine andere Projektdatei gehen so nie verloren. Diese Version zählt normal weiter, ihr `end` liegt vor der neuen Bitte. Ihre Karte steht deshalb unter der Antwort davor, nach deren eigener Version. Fehlt nach `studio_version_create` eine Nummer dazwischen, lädt die Oberfläche die übrigen Versionen über `studio_thread_load` nach.

Nach jeder Antwort und nach dem Zurückholen ist das ganze Video offen, nie eine Szene daraus. Die Zeitmarke steht wieder dort, wo der Nutzer sie hatte, bei einem neuen Video am Anfang.

`ai_agent` bekommt zusätzlich `studio: StudioTurn | null`. `null` verhält sich genau wie bisher. `studio.address` ist die Adresse, die beim Schreiben der Nachricht als `baseUrl` in `ai_profiles` stand (`null` ohne Adresse). Passt sie nicht zum jetzigen Anbieter oder fehlt sie, geht nichts hinaus.

## Store

`src/features/studio/lib/studio-store.ts` (zustand, `useStudioStore`) verbindet Rahmen und Gespräch. Der Rahmen (`shell/`, `preview/`) nutzt nur diese Felder:

| Art | Namen |
| --- | --- |
| Zustand | `projects`, `projectsStatus`, `projectsError`, `activeThreadId`, `newThreadProject`, `beside`, `runningThreadIds`, `waitingThreadIds`, `failedThreadIds`, `queuedThreadIds`, `draft.notes` |
| Aktionen | `loadProjects()`, `openThread(id)`, `newThread(project?)`, `renameThread(id, title)`, `archiveThread(id, archived)`, `markThread(id, unread)`, `pinThread(id, pinned)`, `orderPinned(ids)`, `suggestTitle(id)`, `deleteThreads(ids)`, `openBeside(id)`, `focusBeside()`, `closeBeside()`, `stopThread(id)`, `forkThread(id)`, `addNote(note)`, `updateNote(note)`, `removeNote(id)` |

- Aktionen melden Fehler selbst und lehnen nie ab.
- `StudioNote`: `from` und `to` in Sekunden der Komposition, `x` und `y` in Kompositionspixeln (Ursprung links oben), `to: null` ist ein Zeitpunkt.
- `newThreadProject` ist der Projektpfad des nächsten neuen Chats, `null` heißt neues Video. Öffnet sich ein anderes Projekt, während keine Antwort läuft, wechselt der Rahmen zu dessen neuestem Chat, ohne Chat zu `newThread(<Pfad>)`.
- `StudioConversation` (ohne Props) füllt die mittlere Karte als Flex-Spalte. Karte, Landmarke „Gespräch“ und Größe liefert der Rahmen; `draft.notes` zeigt das Eingabefeld in derselben Reihenfolge, die Leiste nummeriert sie ab 1.

## Werkzeuge der KI im Studio

Zusätzlich zu den Werkzeugen des KI-Chats, aber ohne dessen Karten `draft_issue` und `show_steps` (sie führen durch den Editor):

| Werkzeug | Zweck |
| --- | --- |
| `look` | mehrere Bilder einer Komposition oder eines Mediums mit Zeiten auf einem Bogen |
| `space` | misst, was wo steht: Kästen, Reihenfolge, Verdeckung, freie Flächen, Lage im Raum, gelöste Kamera (siehe `code-scenes.md`) |
| `transcript` | Sprache eines Mediums oder der Komposition mit Wortzeiten, lokal erkannt |
| `rough_cut` | Schnittliste aus Quellbereichen in einem Schritt auf die Timeline legen |
| `captions` | Untertitel Wort für Wort aus der Sprache der Komposition |
| `add_graphic` | SVG als bearbeitbare Formebenen einfügen |
| `check_video` | prüft Text außerhalb des sicheren Bereichs oder hinter anderen Ebenen, zu kurze Lesezeit, leere oder schwarze Stellen, Pegel, Lücken |
| `export_video` | MP4 in den Ordner `Export` neben dem Projekt schreiben |
| `save_style` | aktuellen Look als Stil speichern |
| `code_scene` | Einstellung als Code ansehen, rechnen und als Video einsetzen, siehe [code-scenes.md](code-scenes.md) |
| `tasks` | Aufgabenliste im Chat zeigen und abhaken |
| `ask_user` | Karte mit höchstens drei Fragen und Antworten zum Anklicken |
| `delegate`, `skill`, `font` | Subagenten starten, Skills lesen und vorschlagen, Schriften suchen und laden, siehe [studio-threads.md](studio-threads.md) |

Form, die das Gespräch liest (`src/features/studio/lib/studio-tool-schemas.ts`):

| Werkzeug | Eingabe oder Ergebnis |
| --- | --- |
| `tasks` | Eingabe `{tasks: [{title, state: "open" \| "active" \| "done"}]}`, immer die ganze Liste; ein neuer Aufruf ersetzt sie. Beim ersten Mal zusätzlich `name`, der Kurzname des Videos (2 bis 60 Zeichen, sonst übergehen) |
| `ask_user` | Eingabe `{questions: [{question, options: string[], multiple?: boolean}]}`, höchstens drei; das Ergebnis ist je Frage eine Zeile „Frage: Antwort“ |
| `look`, `space` | Ergebnis als Text plus `image` (PNG in Base64) |
| `export_video` | Ergebnis `{path, width?, height?, seconds?, bytes?}` |
| `save_style` | Ergebnis `{id, name}` |
| `transcript`, `captions` | fehlt das Sprachmodell, enthält die Fehlermeldung das Wort „Sprachmodell“. Danach führt die KI in dieser Antwort nichts mehr aus; laden lässt es nur der Knopf der Oberfläche, nie die KI |

`end` in `versions` und `answers` ist die Zahl der Nachrichten bis dahin. Lange Schritte melden sich über den Kanal von `ai_agent` mit `{type: "progress", text, share}`; das nächste Ergebnis beendet die Anzeige.

Schutz in Rust, nicht nur im Prompt: `ai_agent` und die Versionsbefehle arbeiten nur, wenn das offene Projekt das des Chats ist; wechselt es während einer Antwort, ändert die KI nichts mehr. Projekt öffnen, neu anlegen und „Speichern unter“ sind für die KI gesperrt. „Selbstständig“ gilt nur für neue Dateien im Projektordner, das Ersetzen vorhandener Dateien fragt; geprüft wird der Name, den die Engine wirklich schreibt. Eine Freigabe gilt nur für das Projekt, in dem gefragt wurde. Pfade außerhalb der erlaubten Ordner lehnt schon der Name ab, sie werden nie aufgerufen. Unbekannte Befehle werden abgelehnt, bevor jemand gefragt wird. `save_style` fragt immer. SVG darf nur Formen enthalten.

Grenzen je Antwort: 250 Aufrufe, 15 Minuten ohne Lebenszeichen. Rückfragen warten neun Minuten. „Selbstständig“ gibt nur Schreiben im Projektordner frei; Downloads, Skripte und fremde Ordner fragen immer. „Erst planen“ erlaubt nur lesende Werkzeuge, `tasks` und `ask_user`.

## Abnahme

1. Text zu Motion-Video ohne Material.
2. Sprechvideo: Pausen und Versprecher raus, 9:16, Untertitel Wort für Wort, Titel, Export.
3. Mehrere Clips und Musik: Montage im Takt.
4. Zeitnotizen: mehrere Stellen in einer Nachricht ändern, der Rest bleibt gleich.
5. Stil per `#` anwenden, aus einem fertigen Video speichern und in einem neuen Projekt nutzen.
6. Referenzvideo als Vorlage.
7. Warteschlange, Stoppen, „Jetzt senden“, drei Chats zugleich, Subagenten, App-Neustart mitten in der Arbeit.
8. Version zurückholen, als Variante weiterarbeiten.
9. Offenes ungespeichertes Projekt im Editor geht nie verloren.
10. Kein Anbieter, abgemeldet, Limit erreicht, offline, Modell ohne Werkzeuge, kein Sprachmodell, fehlende Medien, voller Datenträger.
11. Tastatur, Screenreader, hell und dunkel, 1000 × 700 bis 4K, reduzierte Bewegung.
12. Der bisherige Editor verhält sich unverändert.
