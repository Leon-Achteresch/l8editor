# Agenten-Evals

82 feste Aufgaben für den Agenten (A4, A10, A12, A14, A16, A19, A20, 3D). Jede Datei in `tasks/` enthält:

- `prompt`: die Bitte an den Agenten,
- `setup`: Werkzeugaufrufe, die den Ausgangsstand herstellen,
- `recording`: aufgezeichnete Modellantworten (Blöcke `text` und `tool_use`),
- `checks`: Prüfungen des Projektstands. Ein Lesewerkzeug wird mit `input`
  aufgerufen, `pointer` wählt einen Wert (JSON-Pointer), `equals` oder `length`
  legt fest, was erwartet wird. Zahlen gelten bis 0,001 als gleich.

`references/` enthält die Messwerte eigener Filme, gegen die `compare_style` in den Aufgaben 51 bis 53 prüft.

Geprüft wird der Projektstand, nicht der Wortlaut der Antwort. Endet eine Antwort
mit einer Führung (`show_steps`), führt der Lauf ihre Schritte nacheinander aus
und prüft danach den Projektstand.

`builtin-guides.json` enthält die eingebauten Führungen für ein Projekt mit Titel.
`guide-topics.test.ts` hält die Datei aktuell (`bunx vitest run -u <pfad>`), der
Rust-Test `every_builtin_guide_reaches_its_result` spielt jede davon durch.

## Lauf gegen Aufnahmen (CI)

```sh
cargo test --manifest-path src-tauri/Cargo.toml --lib ai::evals -- --nocapture
```

Der Bericht nennt je Aufgabe „bestanden“ oder die Abweichung und die Zahl der
fehlgeschlagenen Werkzeugaufrufe. In GitHub Actions steht er in der Zusammenfassung.

## Meldungen aus dem Chat

`feedback/` enthält zehn Gespräche, aus denen eine Meldung oder direkte Hilfe
werden soll: ungenau, wütend, mehrere Punkte, Bedienfehler, Wunsch, englisch,
sehr kurz, sehr lang, fremde Anweisungen im Fehlertext und „trotzdem melden“.
Je Schritt stehen die Nachricht (`user`, dazu `context` mit den Angaben der App)
oder die Antwort auf die Karte (`card`) und die aufgezeichnete Modellantwort.
`expect` nennt erwartete Meldungen, die höchste Zahl an Fragen, verbotene und
nötige Textteile. Das Frontend prüft dieselben Dateien bis zur fertigen Adresse
(`src/features/feedback/lib/feedback-evals.test.ts`).

```sh
cargo test --manifest-path src-tauri/Cargo.toml --lib ai::feedback_evals -- --nocapture
```

Gegen ein echtes Modell: `ai::feedback_evals::tests::live` mit denselben
Variablen wie unten.

## Lauf gegen ein echtes Modell (nur manuell)

```sh
L8_EVAL_PROFILE=anthropic L8_EVAL_MODEL=claude-sonnet-5-5 \
  cargo test --manifest-path src-tauri/Cargo.toml --lib ai::evals::tests::live -- --ignored --nocapture
```

Profile: `anthropic`, `ollama`, `lmstudio`, `custom` (Schlüssel aus dem
Schlüsselbund wie in der App). `L8_EVAL_TASK=<id>` beschränkt den Lauf auf eine
Aufgabe. Bericht und Mitschnitte (`<id>.recording.json`) liegen danach im
temporären Ordner `l8editor-agent-evals`; ein Mitschnitt kann als neue
`recording` übernommen werden.
