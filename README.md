# l8editor

Quelloffener Motion-Design- und Videoeditor für den Desktop. Tauri 2, React 19, TypeScript und Vite mit Bun als Paketmanager.

## Starten

```sh
bun install --frozen-lockfile
bun run tauri dev  # Desktop-App mit Rust-Backend
bun run dev        # Frontend im Browser, Port 1420
```

Die Desktop-App benötigt die [Tauri-Systemvoraussetzungen](https://v2.tauri.app/start/prerequisites/), insbesondere Rust und die nativen Build-Werkzeuge. Der vorhandene `greet`-Befehl läuft nur in Tauri. Im Browser werden fehlende native Funktionen als verständlicher Fehler angezeigt.

## Eingerichtete Bibliotheken

| Bibliothek | Einrichtung und Einstieg |
| --- | --- |
| [TanStack Router](https://tanstack.com/router/latest/docs/installation/with-vite) | Dateibasierte Routen in `src/routes/`, automatische Code-Aufteilung durch das Vite-Plugin, typisierte Navigation und Query-Client im Router-Kontext. Hash-History funktioniert auch mit Tauri-Protokollen und beim Neuladen ohne Server-Rewrites. |
| [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview) | `src/lib/query-client.ts` erstellt einen gemeinsamen Client außerhalb des React-Renderzyklus. Standardwerte: 60 s Frische, 5 min Cache-Aufbewahrung, ein Query-Retry, kein Fokus-Refetch und keine Mutation-Retries. Die Begrüßung verwendet typisierte `queryOptions` mit normalisiertem Cache-Key. Lokale IPC-Abfragen laufen auch offline. |
| [TanStack Pacer](https://tanstack.com/pacer/latest/docs/framework/react/quick-start) | Zentraler `PacerProvider` und gemeinsame Debounce-Optionen in `src/lib/pacer.ts` (300 ms). Das Formular validiert während der Eingabe verzögert und beim Absenden sofort. Ausstehende Validierungen werden beim Absenden und Unmount abgebrochen. |
| [TanStack Hotkeys](https://tanstack.com/hotkeys/latest/docs/framework/react/quick-start) | Zentraler `HotkeysProvider`, typisierte Shortcuts in `src/lib/hotkeys.ts`. `Mod+K` fokussiert das Namensfeld: Cmd auf macOS, Ctrl auf Windows/Linux. Die sichtbare Beschriftung verwendet dieselbe Definition. |
| [Zustand](https://zustand.docs.pmnd.rs/reference/integrations/persisting-store-data) | `src/stores/ui-store.ts` hält die Theme-Präferenz (`system`, `light`, `dark`) mit gezielten Selektoren, versionierter Local-Storage-Persistenz und Redux-DevTools-Anbindung im Entwicklungsmodus. Nur Daten werden gespeichert; Zod prüft sie beim Wiederherstellen. |
| [Zod](https://zod.dev/basics) | Validiert Formular-/IPC-Eingaben, native Antworten und gespeicherte Einstellungen. TypeScript-Typen werden aus den Schemas abgeleitet. Ungültige Namen lösen keinen nativen Aufruf aus. |
| [Motion](https://motion.dev/docs/react-lazy-motion) | Paket `motion`, React-API aus `motion/react`. `MotionConfig` berücksichtigt die Systemeinstellung für reduzierte Bewegung. `LazyMotion` lädt Animationsfunktionen separat; Komponenten verwenden `m` statt `motion`. |

Die Provider liegen in `src/providers/app-providers.tsx`. `src/main.tsx` erstellt genau einen Query-Client und einen Router pro Fenster. `src/App.tsx` enthält das Layout, die persistente Theme-Auswahl und den Route-Outlet. Das bisherige Begrüßungsbeispiel liegt in `src/greeting/` und zeigt die Bibliotheken im Zusammenspiel.

## Neue Funktionen ergänzen

- Neue Seiten als `src/routes/<seite>.tsx` mit `createFileRoute` anlegen. Vite aktualisiert `src/routeTree.gen.ts` automatisch. Die generierte Datei nicht manuell bearbeiten; sie gehört mit ins Repository.
- Gemeinsame Query-Definitionen mit `queryOptions` beim jeweiligen Feature ablegen. Loader greifen über `context.queryClient.ensureQueryData(...)` auf denselben Cache wie `useQuery` zu.
- Asynchrone Backend-Daten in Query halten, globale UI-Einstellungen in Zustand und kurzlebige Formularwerte lokal in React.
- Eingaben und externe Daten an der Grenze mit Zod validieren; für erwartbare Eingabefehler `safeParse` verwenden.
- Hooks aus `@tanstack/react-pacer` direkt verwenden; für Debouncer `defaultDebounceOptions` importieren, da die Hook-Typen `wait` auch mit einem Provider verlangen.
- Shortcuts in `src/lib/hotkeys.ts` deklarieren und mit `useHotkey` in der Komponente registrieren, zu der die Aktion gehört. Dialoge können eigene `HotkeysProvider`-Scopes bekommen.
- Animationen mit `import { m } from "motion/react"` ergänzen. Der globale Provider konfiguriert Übergänge und reduzierte Bewegung.

Der Alias `@/` zeigt in Vite, TypeScript und Vitest auf `src/`.

## Devtools und Prüfungen

Router- und Query-Devtools werden im Entwicklungsmodus bei Bedarf geladen (unten links bzw. rechts). Produktions-Builds enthalten diese Panels nicht. Der Zustand-Store ist über die Redux-DevTools-Erweiterung sichtbar, falls installiert.

```sh
bun run routes:generate # Routen ohne laufenden Dev-Server generieren
bun run typecheck       # Routen generieren, App und Konfigurationen typprüfen
bun run test            # Vitest-Tests einmal ausführen
bun run test:watch      # Tests im Watch-Modus
bun run build           # Typprüfung und Frontend-Produktionsbuild
bun run desktop:build   # Signierter Desktop-Release, siehe docs/desktop-releases.md
```

Vitest verwendet jsdom und React Testing Library. Die Tests prüfen Routing und Hash-History, Query-Caching und Offline-IPC, Zod-Datengrenzen, Pacer-Debouncing, Shortcut-Lebenszyklen, Fehleranzeige und Zustand-Persistenz einschließlich ungültiger gespeicherter Daten. Native IPC-Aufrufe werden dabei gemockt; die Tests starten keine Desktop-App.

## Desktop und Updates

Native Dateidialoge, Drag-and-drop, Fensterzustand, Einzelinstanz und Schutz
ungespeicherter Projekte sind integriert. Die App läuft lokal, ohne Konto und
ohne Backend. „App & Updates“ ist im Projektmenü und im nativen App-Menü
erreichbar. Signierte Updates kommen direkt aus den öffentlichen
[GitHub Releases](https://github.com/Leon-Achteresch/l8editor/releases).
Release-Ablauf: [Desktop-Releases](docs/desktop-releases.md).
Canva-Import mit eigener Canva-Integration: [Canva](docs/canva.md).

## Lizenz

[Apache License 2.0](LICENSE). Hinweise zu enthaltener Software: [NOTICE](NOTICE).
Sicherheitslücken bitte wie in [SECURITY.md](SECURITY.md) beschrieben melden.
