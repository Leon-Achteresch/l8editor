# Mitmachen

Fehlerberichte, Ideen, Doku und Code sind willkommen. Für den Umgang
miteinander gilt der [Verhaltenskodex](CODE_OF_CONDUCT.md).

## Fehler oder Idee melden

[Neues Issue anlegen](https://github.com/Leon-Achteresch/l8editor/issues/new/choose)
und die Vorlage ausfüllen. Sicherheitslücken bitte nur wie in
[SECURITY.md](SECURITY.md) beschrieben melden.

## Code beitragen

1. Voraussetzungen aus dem [README](README.md#selbst-bauen) installieren.
2. Repository forken, dabei **Copy the main branch only** abwählen. Den Fork
   klonen und von `development` abzweigen:
   `git switch -c mein-thema origin/development`.
3. `bun install --frozen-lockfile` und `bun run tauri dev` starten.
4. Ändern, testen, in kleinen Commits sichern. Der Titel sagt auf Englisch, was
   sich für Anwender ändert: `Add …` für Neues, `Fix …` für Fehler. Daraus
   entstehen Version und
   [Release-Notes](docs/desktop-releases.md#version).
5. Pull Request gegen `development` öffnen. `main` enthält nur Releases.

Bei größeren Vorhaben hilft vorher ein kurzes Issue, damit niemand doppelt
arbeitet.

## Prüfungen

```sh
bun run typecheck
bun run test
cargo test --manifest-path src-tauri/Cargo.toml --lib --locked
```

Die CI wiederholt Typprüfung und Frontend-Tests auf Linux und die Rust-Tests
auf Linux, macOS und Windows. Einen einzelnen Test startet `bun run test src/pfad/zur/datei.test.tsx`.

## Regeln für den Code

- [AGENTS.md](AGENTS.md) enthält alle Projektregeln: eine Komponente je Datei,
  vorhandene Bausteine aus `src/components/` nutzen, Typen in `types/`.
- [Aufbau des Projekts](docs/architecture.md) zeigt, wo was liegt.
- Neue Abhängigkeiten nur, wenn sie nötig sind und ihre Lizenz zu Apache-2.0
  passt. `bun run build` bricht bei unbekannten oder Copyleft-Lizenzen ab.
- Keine Schlüssel, privaten Medien, Namen oder lokalen Pfade einchecken.
- Schriften, Bilder und Beispielmedien brauchen Quelle und Lizenz, siehe
  [Drittanbieter-Hinweise](docs/third-party/README.md).

## Lizenz deines Beitrags

Beiträge stehen unter der [Apache License 2.0](LICENSE), siehe Abschnitt 5 der
Lizenz. Eine zusätzliche Vereinbarung ist nicht nötig. Name und Logo „l8editor“
sind davon ausgenommen, siehe [TRADEMARK.md](TRADEMARK.md).
