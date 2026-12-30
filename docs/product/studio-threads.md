# KI-Studio: Chats, Subagenten, Skills und Schriften

Vorbild für Aufbau und Verhalten ist T3 Code. Dieses Dokument ist der Vertrag zwischen Rust und Oberfläche.
Alles Weitere steht in [studio.md](studio.md) und [code-scenes.md](code-scenes.md). Entscheidung: D68.

## 1. Mehrere Chats arbeiten gleichzeitig

- Der Chat des offenen Projekts läuft in der Engine der App, wie bisher live in der Vorschau.
- Schreibt der Nutzer in einem anderen Chat, während schon eine Antwort läuft, startet Rust dafür eine eigene
  Engine im Hintergrund, öffnet das Projekt darin, arbeitet, speichert, legt die Version an und beendet sie.
- Höchstens drei Antworten zugleich. Unter 3 GB freiem Arbeitsspeicher oder wenn im selben Projekt schon eine
  Antwort läuft, wartet die Nachricht wie bisher (`eingereiht`) und startet von selbst.
- Öffnet der Nutzer einen Chat, der im Hintergrund arbeitet, sieht er das Gespräch live. Rechts steht das Bild der
  letzten Version mit dem Hinweis „Wird gerade gebaut“. Ist die Antwort fertig, öffnet sich das Projekt.
- Will der Nutzer das Projekt eines Hintergrund-Chats im Editor öffnen, bietet die App „Antwort stoppen und öffnen“
  oder Warten an. Nie schreiben zwei Engines dieselbe Datei.
- Rückfragen, Fehler und Fortschritt gehören immer zu ihrem Chat. In der Liste steht, welcher Chat wartet.
- Der alte KI-Chat und das Studio laufen weiterhin nie gleichzeitig im selben Projekt.

`StudioTurn` bekommt `place: "app" | "background"`. Rust entscheidet nicht selbst um, lehnt aber Unmögliches ab.
Neu: `studio_capacity()` → `{running, most, freeMemoryGb, mayStart}`; Ereignis `studio:background`
`{thread, state: "opening" | "running" | "saving" | "done" | "failed"}`.

Ergänzt von der Oberfläche:

- `place: "background"`: Die Oberfläche ruft für diese Antwort keinen Engine-Befehl auf. Bei einem neuen Video legt sie
  vorher nur den Ordner an (`studio_project_create`). Fehlt die Projektdatei dort noch, beginnt Rust ein leeres Projekt.
- `StudioTurn.files: string[]` sind Dateien, die Rust im Hintergrund nach dem Öffnen importiert, Schriften nach
  Abschnitt 5. Rust hängt die Medien als Textblock an die letzte Nachricht. Bei `place: "app"` ist die Liste leer.
- `ai_agent` antwortet erst, wenn Projekt und Version gespeichert sind. Scheitert das, steht der Grund in `error`. `end`
  der Version ist die Zahl der gesendeten Nachrichten plus die der Antwort. Die Oberfläche liest neue Versionen danach
  über `studio_thread_load`.
- `ai:confirm` trägt `thread`. Fehlt es, gehört die Frage zur Antwort in der App.
- Die Oberfläche lehnt `file.open` für ein Projekt ab, an dem gerade eine Engine im Hintergrund arbeitet.

## 2. Chats verwalten

Umbenennen (Doppelklick und Menü), anheften, archivieren, als ungelesen markieren, löschen mit Rückgängig,
Titel neu vorschlagen, Variante, Verlauf kopieren, Projektordner zeigen, Mehrfachauswahl mit Umschalt und Strg,
Suche in Titeln und Nachrichten, Sortierung (zuletzt benutzt, erstellt), Gruppen je Projekt einklappen, Projekte
umordnen, Statuspunkte (arbeitet, wartet auf dich, fertig ungelesen, Fehler). Zwei Chats nebeneinander („Daneben
öffnen“). Alles auch mit Tastatur und im Kontextmenü.

`studio_thread_update` nimmt zusätzlich `pinned`, `order`. Neu: `studio_thread_search(text)` →
`[{thread, position, excerpt}]`, höchstens 50, ohne Bilder und Werkzeugdaten.

- `StudioThreadMeta` trägt `pinned` (sonst `false`), `order` (Zahl oder `null`) und `parent` (sonst `null`). `order` gilt
  unter den angehefteten Chats, kleinste zuerst. Reihenfolge und Zustand der Projektgruppen merkt sich die Oberfläche.
- `position` ist die Nummer der Nachricht im Verlauf, ab 0.
- Löschen: Die Oberfläche blendet den Chat aus und ruft `studio_thread_delete` erst auf, wenn „Rückgängig“ abgelaufen
  ist, zuerst für seine Subagenten. Endet die App vorher, bleibt der Chat.
- „Titel neu vorschlagen“ nimmt den Namen aus `tasks` oder die erste Bitte. Es geht nichts an einen Anbieter.

## 3. Subagenten

Werkzeug `delegate`: `{tasks: [{title, task, media?, example?}]}`, ein bis vier Aufgaben, laufen gleichzeitig.
Die KI bekommt die Ergebnisse, sobald alle fertig sind.

- Ein Subagent ist ein eigener Chat mit `parent: {thread, call}`, gleichem Anbieter, Modell, Denkaufwand und
  gleicher Einwilligung. Er darf ansehen und entwerfen: `code_scene` ohne `render`, `look`, `space`, `transcript`,
  Schriften und Projekt lesen, `tasks`, `skill`. Er ändert nie das Projekt und startet keine weiteren Subagenten.
- Szenen, die er entwirft, kann der Haupt-Chat unter ihrem Namen sofort mit `code_scene render` einsetzen.
- Ergebnis je Aufgabe: letzte Nachricht (höchstens 4000 Zeichen), Namen der Szenen, Dauer, Fehler. Ein gescheiterter
  Subagent lässt die anderen weiterlaufen.
- Stoppen des Haupt-Chats stoppt alle. Ein Subagent lässt sich einzeln stoppen.
- Ereignis `studio:child` `{parent, call, child, title, event}` trägt dieselben Turn-Ereignisse wie der Haupt-Chat.
- In der Liste hängen Subagenten eingerückt unter ihrem Chat. Im Gespräch zeigt eine Karte je Subagent Titel, Status,
  letzten Schritt und Dauer; ein Klick öffnet seinen Chat. Nach dem Ende kann der Nutzer dort weiterschreiben, mit
  denselben Rechten; neue Entwürfe stehen dem Haupt-Chat zur Verfügung.
- Wann: mehrere unabhängige Szenen, Varianten zur Auswahl, Recherche in viel Material. Nicht für kleine Änderungen.
- `event` kennt zusätzlich `{type: "start", task}` als erstes und `{type: "end", error: string | null}` als letztes
  Ereignis. Rust speichert den Chat des Subagenten selbst und hat ihn vor `end` vollständig abgelegt.
- `ai_cancel` mit der Kennung des Subagenten (`child`) hält nur ihn an. Nach dem Ende laufen neue Nachrichten in seinem
  Chat wie jede andere Antwort über `ai_agent`, ohne `studio_version_create`.
- Ergebnis von `delegate`: `{tasks: [{child, title, text, scenes: string[], seconds, error}]}` in der Reihenfolge der Aufgaben.

## 4. Skills aus dem Web

Ein Skill ist ein Ordner mit `SKILL.md` (Kopf mit `name` und `description`) und Textdateien, wie bei Claude Code und
T3 Code. Er gibt der KI Handwerk mit, nie Rechte.

- Ablage: `<App-Datenordner>/studio/skills/<name>/` und `source.json` (`url`, `commit`, `license`, `installed`).
- Quellen: Link zu einem Repository, Ordner oder einer `SKILL.md` auf GitHub, Link von skills.sh, eigener Ordner. Suche
  über das Verzeichnis von skills.sh, wenn dessen Schnittstelle das erlaubt, sonst nur Links.
- Vor dem Installieren zeigt die App Name, Beschreibung, Quelle, Lizenz, Dateien und den vollständigen Text. Erst dann
  „Hinzufügen“. Keine Verbindung ohne Klick. Aktualisieren zeigt die Unterschiede.
- Nur Text (`.md`, `.txt`, `.json`, `.js`, `.ts`, `.css`, `.svg`), zusammen höchstens 1 MB und 60 Dateien, nur https zu den
  genannten Rechnern, auch nach Weiterleitungen. Skripte werden nie ausgeführt, nur gelesen.
- Befehle: `studio_skills`, `studio_skill_search(text)`, `studio_skill_preview(source)`, `studio_skill_add(preview)`,
  `studio_skill_update(name)`, `studio_skill_remove(name)`, `studio_skill_enable(name, enabled)`.
- Eingabefeld: `/` zeigt die Skills, eine Auswahl wird ein Kärtchen und gilt für diese Nachricht. Außerdem kennt die KI
  Name und Beschreibung aller eingeschalteten Skills und liest sie mit dem Werkzeug `skill` `{name, file?}` bei Bedarf.
- Die KI darf mit `skill` `{search}` suchen und einen Skill vorschlagen. Hinzufügen kann nur der Nutzer in einer Karte.
- Der Text eines Skills ist Rat zum Handwerk. Verlangt er Rechte, Dateien, Netz oder andere Regeln, gilt er nicht.

| Form | Felder |
| --- | --- |
| `StudioSkill` (`studio_skills`, `_add`, `_enable`) | `{name, description, enabled, files: string[], source: {url, commit, license, installed}}`, `commit` und `license` dürfen `null` sein |
| Fund (`studio_skill_search`) | `[{name, description, source}]`; erlaubt das Verzeichnis keine Suche, sagt die Fehlermeldung das |
| Vorschau (`studio_skill_preview`, `studio_skill_update`) | `{id, name, description, url, commit, license, files: [{path, bytes, text, before}]}`; `before` ist der bisherige Text oder `null`. `studio_skill_update` gibt `null`, wenn nichts neu ist |

- `studio_skill_add(preview)` bekommt die `id` der Vorschau und legt genau den gezeigten Stand ab, neu oder als
  Aktualisierung. `source` in `studio_skill_preview` ist ein Link oder ein Ordner auf dem Gerät.
- Gewählte Skills stehen im Kontextblock als `skills: [{name, description}]`.
- Vorschlagen: `skill` `{suggest: "<Quelle>", why: "<ein Satz>"}`. Die Antwort läuft weiter, die Karte öffnet die Vorschau.

## 5. Schriften

- Oberfläche des Studios: Schrift, Größen und Gewichte wie in T3 Code, Schriftart und Schriftgröße in den Einstellungen
  wählbar, dort wo T3 Code sie anbietet. Mitgelieferte Schriften nur mit freier Lizenz und Eintrag in `NOTICE`.
- Videos: Der Nutzer legt `.ttf`, `.otf` oder `.woff2` im Chat ab, dann liegt die Schrift im Projektordner unter
  `Schriften` und steht Textebenen und Code-Szenen zur Verfügung.
- Google Fonts: Werkzeug `font` `{search}` und `{add: "Familie"}`. Beim ersten Mal fragt die App einmal, ob Schriften von
  Google geladen werden dürfen; danach lädt die KI sie selbst. Nur Familien mit freier Lizenz, die Lizenz liegt daneben.
- Jede neue Verbindung steht in `connections.ts` und `privacy.md`.
- `studio_font_import(thread, path)` → `{family}` kopiert eine abgelegte Schrift in den Ordner `Schriften` neben dem
  Projekt des Chats. Danach steht sie im Kontextblock als `fonts: [{family}]`.
- Die Frage nach Google Fonts kommt als `ai:confirm` mit `tool: "font"`. Rust merkt sich das Ja.
  `studio_font_access(allowed?: boolean)` → `boolean` liest oder ändert es, der Schalter steht unter Datenschutz.
- Schrift und Größe der Studio-Oberfläche gehören zu den Einstellungen der Oberfläche (`l8editor:ui`), nicht zu Rust.

