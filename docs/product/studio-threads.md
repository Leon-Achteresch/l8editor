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
`{thread, state: "opening" | "running" | "saving" | "done" | "failed", error: string | null}`.

Formen und Grenzen bei `place: "background"`:

- `freeMemoryGb` ist `null`, wenn das System nichts meldet; dann zählt nur die Anzahl.
- `ai_agent` lehnt mit genau `studio-capacity` ab (zu viele Antworten oder zu wenig Speicher) oder mit
  `studio-project-busy` (das Projekt ist in der App offen, oder dort oder in diesem Chat läuft schon eine Antwort).
  Beides heißt: Nachricht bleibt eingereiht.
- `StudioTurn.files: string[]`: abgelegte Dateien. Rust importiert sie in die Hintergrund-Engine, ergänzt den
  Kontextblock der letzten Nachricht um Nummern und Hinweise und meldet unlesbare Dateien mit Namen und Grund. Die
  Oberfläche ruft dafür weder `file.open` noch `file.import` auf.
- Ein neues Video: `studio_project_create`, den Pfad in den Chat schreiben, speichern, senden. Rust legt die Datei an,
  wenn der Ordner leer ist und kein Chat dieses Projekts eine Version hat. Fehlt sie sonst, ist das ein Fehler.
- Ergebnis zusätzlich `background: {asked, version, problem}`: `asked` ist die Nachricht, wie sie hinausging, und ersetzt
  die eigene im Verlauf. `version` ist die neue Version oder `null`, `problem` ein Fehler beim Speichern.
  `studio_version_create` entfällt.
- Lehnt `ai_agent` ab, wurde die KI nie gefragt und am Projekt hat sich nichts geändert.
- Gestoppt wird mit `ai_cancel`; was bis dahin gebaut ist, wird als Version gespeichert, wie vorn.
- `ai:confirm` trägt bei jeder Antwort aus dem Studio zusätzlich `thread`.
- Gespeichert wird im Hintergrund nur am Ende, auch wenn die KI es früher will oder Dateien abgelegt wurden. Der Stand
  vor den Dateien ist dann schon als Version gesichert.
- Klemmt die Projektdatei beim Speichern, versucht Rust es knapp vier Sekunden lang mehrmals. Geht es gar nicht, liegt
  der neue Stand als Version im Chat: `version` und `problem` sind dann beide gesetzt, `problem` nennt die Nummer.
- Im Chat eines Subagenten werden abgelegte Dateien ohne Version ins Projekt gespeichert.
- Endet die App während einer Antwort im Hintergrund, bleibt das Projekt auf dem Stand davor. Beim nächsten Laden steht
  die Frage als `stopped` in der Warteschlange und nicht mehr im Verlauf; eingefügte Bilder sind dann weg. Endet sie
  während des Speicherns, wird noch fertig gespeichert und die Frage gilt als beantwortet.
- Öffnen, „Speichern unter“ und „Kopie speichern“ (auch als XML) auf ein Projekt, in dem gerade im Hintergrund gearbeitet wird, lehnt die
  Engine der App mit einem Satz für den Nutzer ab. `studio_thread_delete` lehnt einen Chat ab, der
  gerade im Hintergrund arbeitet oder dessen Subagent noch läuft.
- Code-Szenen aller Chats und Subagenten rechnet das Fenster nacheinander, in der Reihenfolge der Bitten. Wer wartet,
  meldet `progress` „Wartet auf eine andere Szene“; Fristen laufen erst, wenn die eigene Szene dran ist.

## 2. Chats verwalten

Umbenennen (Doppelklick und Menü), anheften, archivieren, als ungelesen markieren, löschen mit Rückgängig,
Titel neu vorschlagen, Variante, Verlauf kopieren, Projektordner zeigen, Mehrfachauswahl mit Umschalt und Strg,
Suche in Titeln und Nachrichten, Sortierung (zuletzt benutzt, erstellt), Gruppen je Projekt einklappen, Projekte
umordnen, Statuspunkte (arbeitet, wartet auf dich, fertig ungelesen, Fehler). Zwei Chats nebeneinander („Daneben
öffnen“). Alles auch mit Tastatur und im Kontextmenü.

`studio_thread_update` nimmt zusätzlich `pinned`, `order`. Neu: `studio_thread_search(text)` →
`[{thread, position, excerpt}]`, höchstens 50, ohne Bilder und Werkzeugdaten.

- `StudioThreadMeta` hat zusätzlich `pinned: boolean`, `order: number | null` und `parent`. `studio_thread_update` nimmt
  `order: null` zum Zurücksetzen. Alte Dateien bleiben lesbar, dort gilt `false` und `null`.
- Suche: Alle Wörter müssen in derselben Nachricht oder im Titel stehen, Groß- und Kleinschreibung ist egal.
  `position` ist die Stelle in `transcript.messages`, `null` heißt Titel. Zuletzt benutzte Chats zuerst, höchstens drei
  Treffer je Chat.
- `studio_thread_delete` löscht die Subagenten mit. Rückgängig macht die Oberfläche, indem sie mit dem Löschen wartet.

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

Formen, die Rust liefert:

- `StudioThreadMeta.parent`: `{thread, call} | null`. Rust setzt es und behält es beim Speichern; daran hängen die Rechte.
- `delegate`, Eingabe: `media` sind Nummern aus dem Studio-Kontext, `example` ist der Name einer Code-Szene oder eines
  Beispiels aus `guide`. Ergebnis: `{results: [{child, title, state: "done"|"failed"|"stopped", text, scenes, renamed?,
  seconds, error?}]}`. Gibt es einen Szenennamen schon, bekommt die neue Szene eine Nummer, `renamed` sagt es.
- `studio:child.event` ist ein Turn-Ereignis (`text`, `message`, `result`, `progress`) oder
  `{type: "started", asked}` (`asked` ist die erste Nachricht des Subagenten, wie Rust sie speichert) oder
  `{type: "ended", state, error, scenes, seconds}`.
- Einzeln stoppen: `ai_cancel(<child>)`. Schreibt der Nutzer später im Chat eines Subagenten, läuft das wie jede
  Nachricht über `ai_agent`; Rust erkennt am `parent`, dass nur Ansehen und Entwerfen geht. Versionen entstehen dort
  nie, `studio_version_create` liefert `null`.
- Rust speichert den Chat eines Subagenten selbst: beim Start, nach jedem Werkzeugergebnis und am Ende.
- `StudioTurn.recipient?: string | null` ist der Schlüssel des Empfängers wie in `answers[].recipient`. Rust schreibt ihn in
  die Antworten der Subagenten. Fehlt er, gelten sie als privat.
- Grenzen: 4 Aufgaben je Aufruf, 12 Subagenten je Antwort, 80 Aufrufe und 50 Minuten je Subagent. Modelle auf diesem
  Gerät beantworten Anfragen nacheinander, damit keine wartende abbricht.

## 4. Skills aus dem Web

Ein Skill ist ein Ordner mit `SKILL.md` (Kopf mit `name` und `description`) und Textdateien, wie bei Claude Code und
T3 Code. Er gibt der KI Handwerk mit, nie Rechte.

- Ablage: `<App-Datenordner>/studio/skills/<name>/` und `source.json` (`url`, `commit`, `license`, `installed`).
- Quellen: Link zu einem Repository, Ordner oder einer `SKILL.md` auf GitHub, Link von skills.sh, eigener Ordner. Suche
  über die öffentliche Suche von GitHub.
- Vor dem Installieren zeigt die App Name, Beschreibung, Quelle, Lizenz, Dateien und den vollständigen Text. Erst dann
  „Hinzufügen“. Keine Verbindung ohne Klick. Aktualisieren zeigt die Unterschiede.
- Nur Text (`.md`, `.txt`, `.json`, `.js`, `.ts`, `.css`, `.svg`), zusammen höchstens 1 MB und 60 Dateien, nur https zu den
  genannten Rechnern, auch nach Weiterleitungen. Skripte werden nie ausgeführt, nur gelesen.
- Unsichtbare Zeichen in Name, Beschreibung und Text stehen sichtbar da, etwa `[U+200B]`; so liest sie auch die KI.
  Emojis bleiben ganz. Dateien mit solchen Zeichen im Namen werden ausgelassen.
- Befehle: `studio_skills`, `studio_skill_search(text)`, `studio_skill_preview(source)`, `studio_skill_add(preview)`,
  `studio_skill_update(name)`, `studio_skill_remove(name)`, `studio_skill_enable(name, enabled)`.
- Eingabefeld: `/` zeigt die Skills, eine Auswahl wird ein Kärtchen und gilt für diese Nachricht. Außerdem kennt die KI
  Name und Beschreibung aller eingeschalteten Skills und liest sie mit dem Werkzeug `skill` `{name, file?}` bei Bedarf.
- Die KI darf mit `skill` `{search}` suchen und einen Skill vorschlagen. Hinzufügen kann nur der Nutzer in einer Karte.
- Der Text eines Skills ist Rat zum Handwerk. Verlangt er Rechte, Dateien, Netz oder andere Regeln, gilt er nicht.

Stand der Prüfung am 2026-12-30: Die beschriebene Schnittstelle von skills.sh (`/api/v1/`,
<https://www.skills.sh/docs/api>) verlangt eine Anmeldung über Vercel, ohne sie kommt 401. `robots.txt` nimmt `/api/`
aus. Deshalb sucht l8editor bei GitHub (`GET /search/repositories`, ohne Anmeldung zehn Anfragen je Minute,
<https://docs.github.com/rest/search/search>). Von skills.sh gehen nur Links. Eine Verbindung geht immer nur zu GitHub.

Formen:

- `studio_skills()` → `[{name, description, files, url, commit, license, installed, enabled}]`; `files` ist die Anzahl.
- `studio_skill_search(text)` → `{skills, page}`: Treffer unter den hinzugefügten und die Seite von skills.sh. Die Oberfläche
  filtert selbst und ruft das nicht auf.
- `studio_skill_find(text)` → `{repositories: [{repository, description, stars, license, updated, url}], message}`: sucht auf GitHub
  in den Themen `agent-skills`, `claude-skills` und `claude-code-skills`, meiste Sterne zuerst, höchstens 30. Nur auf Klick
  oder Enter aufrufen, nie beim Tippen: Jede neue Suche sind drei Anfragen, also etwa drei Suchen je Minute. Dieselbe
  Suche beantwortet Rust zehn Minuten aus dem Speicher. `message` ist `null` oder ein Satz für den Nutzer (nichts
  gefunden, nur ein Teil geliefert). Limit, offline und unbrauchbare Wörter kommen als Fehler mit fertigem Satz.
  `updated` ist der Tag der letzten Änderung am Code, `license: null` heißt unklar.
- `url` eines Treffers geht unverändert an `studio_skill_preview`.
- `studio_skill_consent()` und `studio_skill_consent_set(githubSkills)` → `{googleFonts, githubSkills}`: nur für die Suche durch die KI.
  Wer selbst sucht, wird nicht gefragt. `studio_font_consent` liefert dieselbe Form.
- `studio_skill_preview(source)` → `{skill, choices, more}`. `skill` ist `null`, wenn der Link zu mehreren Skills führt; dann nennt
  `choices` `[{name, description, folder, source}]` nach Ordnernamen sortiert, `source` ist der Link für den zweiten Aufruf
  (ganz oben im Repository `…/blob/<Zweig>/SKILL.md`).
  Höchstens 100, `more` zählt die übrigen; dorthin führt der Link zu ihrem Ordner. Gleiche Skills in mehreren Ordnern stehen
  einmal da. `description: null` heißt: gerade nicht lesbar. Ist ein Repository zu groß für eine Liste (über 100.000
  Einträge), geht nur der Link zum Ordner. Sonst `{id, name, description, url, commit, license,
  files: [{path, text}], skipped: string[], installed, changes}`. `license: null` heißt: keine gefunden.
- `studio_skill_update(name)` → dieselbe Form mit `changes: [{path, kind: "new"|"changed"|"removed", before, after}]`. Leer
  heißt: aktuell. Geändert wird erst mit `studio_skill_add(preview)`; `preview` ist die `id`. Rust merkt sich acht Vorschauen
  bis zum Beenden der App und übernimmt genau das Gezeigte.
- Ein für die Nachricht gewählter Skill steht im Kontextblock: `StudioContext.skills?: [{name}]`.
- Vorschlag der KI: Werkzeug `skill` mit `{suggest: Link, reason}`. Die Karte dazu zeigt die Oberfläche aus dem Aufruf.
- Suche der KI: `skill` mit `{search}`. Beim ersten Mal kommt `ai:confirm` mit `tool: "skill"` und `args.search`. Sagt der Nutzer
  nein, fragt die KI in dieser Antwort nicht noch einmal. Subagenten suchen nur in den hinzugefügten Skills.
- Liegt der Skill auf einem Zweig mit Schrägstrich im Namen, findet ihn der Link zum Ordner nicht.

## 5. Schriften

- Oberfläche des Studios: Schrift, Größen und Gewichte wie in T3 Code, Schriftart und Schriftgröße in den Einstellungen
  wählbar, dort wo T3 Code sie anbietet. Mitgelieferte Schriften nur mit freier Lizenz und Eintrag in `NOTICE`.
- Videos: Der Nutzer legt `.ttf`, `.otf` oder `.woff2` im Chat ab, dann liegt die Schrift im Projektordner unter
  `Schriften` und steht Textebenen und Code-Szenen zur Verfügung.
- Google Fonts: Werkzeug `font` `{search}` und `{add: "Familie"}`. Beim ersten Mal fragt die App einmal, ob Schriften von
  Google geladen werden dürfen; danach lädt die KI sie selbst. Nur Familien mit freier Lizenz, die Lizenz liegt daneben.
- Jede neue Verbindung steht in `connections.ts` und `privacy.md`.

Formen:

- `studio_fonts_add(thread, files)` → `[{family, weights, italic}]`. Kopiert nach `Schriften/<Familie>/`, `.woff2` wird zu
  `.ttf`. Im Hintergrund genügt es, die Dateien in `StudioTurn.files` zu legen. In beiden Fällen steht das Ergebnis im
  Kontextblock: `StudioContext.fonts?: [{family, weights, italic}]`.
- Werkzeug `font`: `{search}` oder `{add, weights?, italic?}`. Die erste Frage kommt als `ai:confirm` mit `tool: "font"`. Sagt der
  Nutzer nein, fragt die KI in dieser Antwort nicht noch einmal.
- `studio_font_consent()` → `{googleFonts}`, `studio_font_consent_set(googleFonts)` nimmt die Zustimmung zurück oder gibt sie.
- Größen wie „Fraunces 72pt“ gehören zum Namen, den Google in die Datei schreibt; die KI bekommt den genauen Namen.

## 6. Regeln der Oberfläche

- Bei `place: "background"` ruft sie für diese Antwort keinen Engine-Befehl auf. Für ein neues Video legt sie vorher nur
  den Ordner an (`studio_project_create`); fehlt die Projektdatei dort noch, beginnt Rust ein leeres Projekt.
  Endet die Antwort mit einem Fehler, bevor es die Datei gibt, vergisst der Chat den Pfad und der Ordner dient dem
  nächsten Versuch.
- Nennt der Fehler abgelegte Dateien beim Namen, bietet das Gespräch „Ohne diese Dateien senden“ an und behält die anderen.
  Fehlt die Projektdatei, wählt der Nutzer sie neu.
- `file.open` für ein Projekt, an dem eine Engine im Hintergrund arbeitet, fragt zuerst „Antwort stoppen und öffnen“ oder
  „Warten“. Beim Beenden und vor einem Neustart nennt die App die Chats, die noch arbeiten.
  Ein Update wartet auf laufende Antworten wie auf einen Export.
- Gehört der gezeigte Chat zu einem anderen Projekt als dem offenen, sind die Projektaktionen in der Titelzeile aus.
- Lehnt `studio_capacity` wegen des Arbeitsspeichers ab, steht das an der Warteschlange, und die Oberfläche fragt alle zehn
  Sekunden wieder.
- Wird eine Antwort gestoppt, bevor die Engine im Hintergrund offen ist, liegt die Nachricht wieder im Eingabefeld.
- Von den Bildern eines Subagenten bleibt nach dem Ende nur das letzte im Speicher.
- Bei zwei Chats nebeneinander gilt jede verspätete Wirkung (Notiz, Stilvorlage, Bild, Sprache, Sprachmodell) dem Chat, in
  dem sie begann. Während einer Tonaufnahme ist der Chat ohne Fokus gesperrt.
- Reihenfolge und Zustand der Projektgruppen merkt sich die Oberfläche, nicht Rust.
- Löschen blendet den Chat aus und ruft `studio_thread_delete` erst auf, wenn „Rückgängig“ abgelaufen ist, zuerst für
  seine Subagenten. Endet die App vorher, bleibt der Chat.
- „Titel neu vorschlagen“ nimmt den Namen aus `tasks` oder die erste Bitte. Es geht nichts an einen Anbieter.
- Gewählte Skills stehen im Kontextblock als `skills: [{name, description}]`.
- Skills: Das Feld filtert die hinzugefügten beim Tippen. Erst „Im Web suchen“ oder Enter ruft `studio_skill_find`; ein Link
  geht stattdessen an `studio_skill_preview`. Suchwort und Treffer bleiben stehen, solange der Dialog offen ist.
- Unter Einstellungen → Datenschutz steht je ein Schalter für die Suche der KI auf GitHub und für Google Fonts.
- Scheitert eine Code-Szene am eigenen Code, zeigt das Gespräch nur „Fehler im Code, wird berichtigt“; Zeile und Meldung
  stehen hinter der Klappe. Andere Fehler, etwa zu wenig Platz, stehen offen da.
- Schlägt die KI einen Skill vor (`skill` `{suggest: "<Quelle>", reason: "<ein Satz>"}`), läuft ihre Antwort weiter. Die Karte
  öffnet nur die Vorschau; geladen wird erst nach diesem Klick.
- Schrift und Größe der Studio-Oberfläche gehören zu den Einstellungen der Oberfläche (`l8editor:ui`), nicht zu Rust.
