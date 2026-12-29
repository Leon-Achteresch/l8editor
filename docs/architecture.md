# Aufbau des Projekts

l8editor ist eine Desktop-App: Die Oberfläche läuft als React-App in einem
Tauri-Fenster, Bearbeitung, Vorschau und Export rechnet eine Rust-Engine im
selben Prozess. Es gibt keinen Server und kein Konto.

```
Oberfläche (React)  →  Tauri-Befehle (Rust)  →  Engine-Thread  →  Projekt, Vorschau, Export
      src/                 src-tauri/src/          src-tauri/engine/
```

## Wo liegt was?

| Pfad | Inhalt |
| --- | --- |
| `src/editor/` | Editor nach Bereichen: Viewer, Timeline, Inspector, Projekt, Export, Effekte |
| `src/features/` | Funktionen außerhalb des Editors: KI-Chat, MCP, Canva, Einstellungen, Updates |
| `src/components/` | Gemeinsame Bausteine; Buttons, Felder und Auswahllisten aus `ui/` |
| `src/routes/` | Seiten. `src/routeTree.gen.ts` wird daraus erzeugt und nicht von Hand bearbeitet |
| `src-tauri/src/` | Tauri-Befehle, KI-Anbindung (`ai/`), MCP-Zugang (`mcp/`), Lizenz, Vorschau |
| `src-tauri/engine/` | Engine auf Basis von EffectCraft, siehe [Engine-Anbindung](engine-integration.md) |
| `scripts/` | Build-, Release-, Prüf- und Messskripte |
| `packaging/`, `Casks/` | Erzeugte Paket-Manifeste, siehe [Paketkanäle](../packaging/README.md) |
| `docs/product/` | Roadmap und Entscheidungen |

## Weg einer Änderung

1. Eine Komponente ruft einen Engine-Befehl auf, zum Beispiel `layer.timeStretch`.
2. `src-tauri/src/l8engine.rs` reicht ihn an den einen Engine-Thread weiter.
   Befehle laufen dort der Reihe nach, Undo und Redo gehören zur Session.
3. Die Oberfläche liest den neuen Stand über `l8.snapshot` und fordert die
   Vorschau an.

KI-Chat und MCP nutzen dieselben Engine-Befehle wie die Oberfläche. Deshalb
lassen sich auch ihre Änderungen rückgängig machen.

## Bibliotheken der Oberfläche

| Bibliothek | Aufgabe und Einstieg |
| --- | --- |
| TanStack Router | Dateibasierte Routen in `src/routes/`, Hash-History |
| TanStack Query | Asynchrone Daten aus dem Backend, Client in `src/lib/query-client.ts` |
| TanStack Pacer | Debouncing, gemeinsame Optionen in `src/lib/pacer.ts` |
| TanStack Hotkeys | Tastenkürzel, deklariert in `src/lib/hotkeys.ts` |
| Zustand | Oberflächen-Einstellungen in `src/stores/` |
| Zod | Prüft Eingaben, Antworten des Backends und gespeicherte Werte. Läuft ohne JIT (`src/lib/zod-jitless.ts`), damit die CSP kein `eval` erlauben muss |
| Motion | Animationen. `LazyMotion` lädt die Funktionen nach, Komponenten verwenden `m` statt `motion` |

Die Provider liegen in `src/providers/app-providers.tsx`. Der Alias `@/` zeigt
in Vite, TypeScript und Vitest auf `src/`.

## Neue Funktionen ergänzen

- Neue Seiten als `src/routes/<seite>.tsx` mit `createFileRoute` anlegen.
- Abfragen mit `queryOptions` beim Feature ablegen, Backend-Daten nicht in
  Zustand spiegeln.
- Eingaben und externe Daten an der Grenze mit Zod prüfen.
- Tastenkürzel in `src/lib/hotkeys.ts` deklarieren und mit `useHotkey` in der
  zuständigen Komponente registrieren.
- Alle weiteren Regeln stehen in [AGENTS.md](../AGENTS.md).

## Tests

Vitest prüft die Oberfläche in jsdom, native Aufrufe sind dabei ersetzt.
`cargo test` prüft Tauri-Schicht, KI-Anbindung und Export. `tests/browser/`
enthält Testseiten für einzelne Bereiche, `tests/agent-evals/` aufgezeichnete
Aufgaben für den KI-Agenten.

Die Engine unter `src-tauri/engine/` hat eigene Tests. Nach einer Änderung dort
reicht lokal die betroffene Crate:
`cargo test --manifest-path src-tauri/engine/Cargo.toml -p l8engine-automation`.
Die CI prüft alle Crates unter Linux, nach einem Push auf `development` auch
unter Windows. Ohne Grafikkarte überspringen sich die GPU-Vergleiche dort, sie
laufen nur lokal. Neue Befehle mit Datei-Parametern müssen in
`crates/automation/src/confine.rs` eingestuft sein, sonst schlägt dort ein Test
fehl.

## CI

| Workflow | Auslöser | Aufgabe |
| --- | --- | --- |
| `validate.yml` | Pull Request | Prüfungen; bei Pull Requests nach `main` zusätzlich alle Installer |
| `desktop-development.yml` | Push auf `development`, von Hand für einen Arbeitsbranch | Prüfungen, alle Installer, Release-Bau ohne Secrets; für Arbeitsbranches nur die Prüfungen |
| `packaging.yml` | Änderung an Paket-Manifesten | Installiert über winget, Scoop, Homebrew, Arch und Flatpak |
| `desktop-release.yml` | Push auf `main`, sonst Probelauf | Wählt die Version, schreibt Notizen, baut, signiert, prüft und veröffentlicht den Release |
| `desktop-updater.yml` | Push mit Updater-Änderungen, Release | Aktualisiert eine installierte Testversion, auch mit Fehlern |
| `retry-unassigned-jobs.yml` | Ende eines Laufs | Startet Jobs neu, denen GitHub keine Maschine zugeteilt hat |
| `desktop-checks.yml`, `desktop-build.yml` | von anderen Workflows | Wiederverwendbare Bausteine |

Die Bun-Version steht nur in `package.json` (`packageManager`), die
Rust-Version nur in `rust-toolchain.toml`. `.github/actions/setup` liest beide.
