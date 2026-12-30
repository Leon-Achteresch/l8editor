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

## 2. Chats verwalten

Umbenennen (Doppelklick und Menü), anheften, archivieren, als ungelesen markieren, löschen mit Rückgängig,
Titel neu vorschlagen, Variante, Verlauf kopieren, Projektordner zeigen, Mehrfachauswahl mit Umschalt und Strg,
Suche in Titeln und Nachrichten, Sortierung (zuletzt benutzt, erstellt), Gruppen je Projekt einklappen, Projekte
umordnen, Statuspunkte (arbeitet, wartet auf dich, fertig ungelesen, Fehler). Zwei Chats nebeneinander („Daneben
öffnen“). Alles auch mit Tastatur und im Kontextmenü.

`studio_thread_update` nimmt zusätzlich `pinned`, `order`. Neu: `studio_thread_search(text)` →
`[{thread, position, excerpt}]`, höchstens 50, ohne Bilder und Werkzeugdaten.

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
- `studio:child.event` ist ein Turn-Ereignis (`text`, `message`, `result`, `progress`) oder `{type: "started"}` oder
  `{type: "ended", state, error, scenes, seconds}`.
- Einzeln stoppen: `ai_cancel(<child>)`. Schreibt der Nutzer später im Chat eines Subagenten, läuft das wie jede
  Nachricht über `ai_agent`; Rust erkennt am `parent`, dass nur Ansehen und Entwerfen geht.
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

## 5. Schriften

- Oberfläche des Studios: Schrift, Größen und Gewichte wie in T3 Code, Schriftart und Schriftgröße in den Einstellungen
  wählbar, dort wo T3 Code sie anbietet. Mitgelieferte Schriften nur mit freier Lizenz und Eintrag in `NOTICE`.
- Videos: Der Nutzer legt `.ttf`, `.otf` oder `.woff2` im Chat ab, dann liegt die Schrift im Projektordner unter
  `Schriften` und steht Textebenen und Code-Szenen zur Verfügung.
- Google Fonts: Werkzeug `font` `{search}` und `{add: "Familie"}`. Beim ersten Mal fragt die App einmal, ob Schriften von
  Google geladen werden dürfen; danach lädt die KI sie selbst. Nur Familien mit freier Lizenz, die Lizenz liegt daneben.
- Jede neue Verbindung steht in `connections.ts` und `privacy.md`.

## 6. Womit die Oberfläche rechnet

Rust liefert die Formen, die Oberfläche prüft sie in `lib/studio-schemas.ts` und `skills/lib/skill-client.ts`.

| Stelle | Form |
| --- | --- |
| `StudioTurn` | zusätzlich `place`, `files: string[]` (nur im Hintergrund gefüllt: Dateien, die Rust nach dem Öffnen importiert) und `recipient` |
| Ergebnis von `ai_agent` | `background: {asked, version, problem} \| null`. `asked` ist die Nachricht, wie Rust sie ergänzt hat, `version` die neue Version, `problem` der Grund, wenn Speichern scheiterte |
| Fehler `studio-capacity`, `studio-project-busy` | heißen „warte wieder“: Die Nachricht bleibt geplant und startet später von selbst |
| `studio:background` | `{thread, state, error}` |
| `studio_capacity` | `freeMemoryGb` darf `null` sein |
| `studio_thread_search` | `position` darf `null` sein |
| `StudioThreadMeta`, `ThreadPatch` | `pinned` (sonst `false`) und `order` (Zahl oder `null`), gültig unter den angehefteten Chats, kleinste zuerst |
| `ai:confirm` | `thread`; fehlt es, gehört die Frage zur Antwort in der App. Bei Subagenten steht die Kennung des Subagenten darin |
| `studio_skills` | `[{name, description, files: number, url, commit, license, installed, enabled}]` |
| `studio_skill_preview(source)` | `{skill: Vorschau \| null, choices: [{name, source}]}`; liegen mehrere Skills in der Quelle, wählt der Nutzer |
| Vorschau, auch `studio_skill_update(name)` | `{id, name, description, url, commit, license, files: [{path, text}], skipped, installed, changes: [{path, kind: "new" \| "changed" \| "removed", before, after}]}`. Ohne `changes` ist nichts neu |
| `studio_skill_add(preview)` | bekommt die `id` der Vorschau und legt genau den gezeigten Stand ab |
| `studio_fonts_add(thread, files)` | `[{family, weights, italic}]`; legt sie neben das Projekt des Chats |
| `studio_font_consent()`, `studio_font_consent_set(googleFonts)` | `{googleFonts}`; die Frage kommt als `ai:confirm` mit `tool: "font"`, der Schalter steht unter Datenschutz |

Regeln der Oberfläche:

- Bei `place: "background"` ruft sie für diese Antwort keinen Engine-Befehl auf. Für ein neues Video legt sie vorher nur
  den Ordner an (`studio_project_create`); fehlt die Projektdatei dort noch, beginnt Rust ein leeres Projekt.
  Endet die Antwort mit einem Fehler, bevor es die Datei gibt, vergisst der Chat den Pfad und der Ordner dient dem
  nächsten Versuch.
- Ein neues Video mit abgelegter Schrift wartet auf die App: Die Schrift liegt schon im Ordner, und Rust beginnt ein
  Projekt nur in einem leeren.
- `file.open` für ein Projekt, an dem eine Engine im Hintergrund arbeitet, fragt zuerst „Antwort stoppen und öffnen“ oder
  „Warten“. Beim Beenden nennt die App die Chats, die noch arbeiten.
- Reihenfolge und Zustand der Projektgruppen merkt sich die Oberfläche, nicht Rust.
- Löschen blendet den Chat aus und ruft `studio_thread_delete` erst auf, wenn „Rückgängig“ abgelaufen ist, zuerst für
  seine Subagenten. Endet die App vorher, bleibt der Chat.
- „Titel neu vorschlagen“ nimmt den Namen aus `tasks` oder die erste Bitte. Es geht nichts an einen Anbieter.
- Gewählte Skills und Schriften stehen im Kontextblock als `skills: [{name, description}]` und `fonts: [{family}]`.
- Schlägt die KI einen Skill vor (`skill` `{suggest: "<Quelle>", why: "<ein Satz>"}`), läuft ihre Antwort weiter. Die Karte
  öffnet nur die Vorschau; geladen wird erst nach diesem Klick.
- Schrift und Größe der Studio-Oberfläche gehören zu den Einstellungen der Oberfläche (`l8editor:ui`), nicht zu Rust.
