# Projektregeln

Diese Regeln gelten für das gesamte Repository. Bei neuen Dateien und Änderungen
sind sie einzuhalten. Bestehenden Code nur im Rahmen der aktuellen Aufgabe
anpassen; keine ungefragten umfassenden Refactorings.

## Struktur und Verantwortlichkeiten

- Genau eine React-Komponente pro selbst geschriebener Datei. Unterkomponenten
  ebenfalls in eigene Dateien auslagern.
- Komponenten enthalten Darstellung und UI-Komposition. Fachlogik, Datenzugriffe
  und wiederverwendbares Verhalten separat halten.
- Custom Hooks in `hooks/` ablegen und mit `use-` benennen.
- Hilfsfunktionen und technische Integrationen in `lib/` ablegen. Reine
  Hilfsfunktionen dürfen keine versteckten Seiteneffekte haben.
- Typen und Interfaces in eigenen Dateien unter `types/` ablegen, einschließlich
  Komponenten-Props. Typen mit `import type` importieren.
- Zusammengehörigen Code nach Feature gruppieren. Feature-spezifische `hooks/`,
  `lib/` und `types/` beim Feature halten; projektweit geteilten Code unter
  `src/hooks/`, `src/lib/` und `src/types/` ablegen.
- Keine Sammeldateien für unzusammenhängende Funktionen oder Typen anlegen.
- Generierte Dateien (z. B. `src/routeTree.gen.ts`) nicht manuell bearbeiten.
  Vorgegebene Strukturen von generierten UI-Bausteinen bei deren Aktualisierung
  erhalten; neue eigene Komponenten folgen den Regeln oben.

## Clean Code

- Jede Funktion und jedes Modul hat eine klar erkennbare Verantwortung.
- Kleine, verständliche Funktionen schreiben. Bei mehreren Verantwortlichkeiten
  aufteilen; keine willkürlichen Zeilenlimits erzwingen.
- Aussagekräftige englische Namen verwenden. Bestehende Dateinamen-Konventionen
  übernehmen; React-Komponenten in PascalCase benennen.
- Frühe Rückgaben bevorzugen und tiefe Verschachtelung vermeiden.
- Gemeinsam genutzte Logik wiederverwenden. Abstraktionen erst einführen, wenn
  sie tatsächliche Wiederholung oder Komplexität reduzieren.
- Magische Werte durch benannte Konstanten mit erkennbarem Zweck ersetzen.
- Toten Code, ungenutzte Imports und auskommentierte Implementierungen entfernen.
- Kommentare erklären Gründe oder nicht offensichtliche Einschränkungen.
- Keine unnötigen Dependencies oder Änderungen außerhalb der Aufgabe einführen.

## TypeScript und React

- Präzise Typen verwenden; `any`, unbegründete Type Assertions und Non-null
  Assertions vermeiden. Externe Daten als `unknown` behandeln und validieren.
- Bestehende Typen wiederverwenden, statt identische Definitionen zu duplizieren.
- Props und State nicht direkt verändern.
- State so lokal wie möglich halten. Ableitbare Werte nicht zusätzlich im State
  speichern.
- Effects nur zur Synchronisierung mit externen Systemen verwenden. Abonnements,
  Timer und andere Ressourcen zuverlässig aufräumen.
- Hook-Abhängigkeiten korrekt angeben; Linter- oder Typfehler nicht pauschal
  unterdrücken.
- Listen mit stabilen fachlichen Keys rendern.
- Memoisierung nur bei begründetem Bedarf einsetzen.
- Semantisches HTML, zugängliche Beschriftungen und Tastaturbedienung beachten.
- Vorhandene UI-Bausteine, Design-Tokens und Styling-Konventionen verwenden.
- Vor neuen UI-Komponenten gezielt nach vorhandenen Komponenten suchen und diese
  wiederverwenden, insbesondere die bestehende CommandPalette für Befehlssuchen.

## Design und UI-Texte

- Jede Funktion genau einmal in der Oberfläche anbieten. Werkzeuge, Zeitanzeigen,
  Namen und Zähler nicht in mehreren Leisten wiederholen; vor neuen Controls
  prüfen, ob es sie schon gibt. Panels folgen derselben Struktur: höchstens eine
  Kopfleiste und eine Fußleiste, gleich hoch und gleich aufgebaut.

- Alle Buttons über `src/components/ui/button.tsx` rendern; reine Icon-Aktionen
  über `src/components/interaction/IconButton.tsx`. Keine direkten `<button>`,
  Motion-Buttons oder parallelen Button-Basiskomponenten außerhalb von `ui/button`.
  Aussehen und Zustände über dessen `variant`-/`size`-Props steuern; keine globale
  zweite Button-Definition oder lokalen Ersatz für deren Standarddarstellung.

- Alle eigenen Input-Felder über `src/components/ui/input.tsx` rendern.
  Keine direkten `<input>`- oder Motion-Input-Implementierungen außerhalb dieser
  Komponente. Auch spezialisierte Felder und Wrapper verwenden `Input`.

- Niemals NativeSelect, native `<select>`-Felder oder Wrapper darum verwenden.
  Bestehende Vorkommen immer ersetzen. Für Auswahllisten die gemeinsame
  `StudioSelect`-Komponente auf Basis von `src/components/ui/select.tsx` nutzen.

- Weniger Text ist besser: Beschriftungen kurz und eindeutig halten, redundante
  Erklärungen vermeiden. Notwendige Hinweise und zugängliche Namen erhalten.
- Reine Icon-Buttons immer mit der gemeinsamen Komponente
  `src/components/interaction/IconButton.tsx` umsetzen.
- `icon`, `title` und `tooltip` sind Pflicht-Props. Der kurze Titel benennt die
  Aktion und dient als zugängliche Beschriftung. Tooltips bei Hover und
  Tastaturfokus anzeigen; den Titel darin klar hervorheben. Zusatztext nur
  verwenden, wenn er über den Titel hinaus hilfreiche Information liefert.
- Fachbegriffe stehen in `src/components/glossary/lib/glossary.json`: ein kurzer
  Satz in einfacher Sprache, dazu ein Canva-Vergleich, wo er hilft. Beschriftungen
  mit `GlossaryTerm` umschließen, `IconButton` bekommt `term`. Gibt es ein
  gleich genaues einfaches Wort, dieses statt des Fachworts verwenden.
  `glossary-coverage.test.ts` meldet Begriffe ohne Eintrag.
- Führungen (`src/features/guide/`) finden Bedienelemente über feste Anker. Wer ein
  Element mit `guideAnchor()` verschiebt oder ersetzt, nimmt den Anker mit;
  `guide-anchors.test.ts` meldet fehlende und doppelte.
- Vorhandene Design-Tokens verwenden; Abstände, Icon-Größen und Ausrichtung
  konsistent und aufgeräumt halten.

## Animationen

- Nutzerpräferenz: Motion für React (`motion/react`, MotionJS) intensiv und
  gezielt für die UI einsetzen. Layout-Übergänge, Zustandswechsel,
  Auswahlindikatoren und Interaktionsfeedback als Teil der Gestaltung planen;
  Animationen kurz, funktional und mit dem ruhigen visuellen Stil abstimmen.
- Vorhandene Motion-Provider, `LazyMotion` und gemeinsame Motion-Helfer nutzen.
  Die zentralen Button- und Input-Komponenten auch für animierte Controls
  beibehalten; keine parallelen `motion.button`-/`motion.input`-Basen einführen.
- Projektweit transitions.dev als Referenz für UI-Animationen verwenden:
  https://github.com/Jakubantalik/transitions.dev.
- Vor neuen Animationen das passende Muster in `skills/transitions-dev/` des
  Referenz-Repositories prüfen und an bestehende UI-Bausteine anpassen.
- Gemeinsame Motion-Tokens in `src/brand/motion.css` und vorhandene
  Motion-Helfer wiederverwenden; keine unabhängigen Timing-Systeme einführen.
- Öffnen und Schließen animieren, den Ursprung am Auslöser ausrichten und
  Animationen kurz und funktional halten. Radix-Zustände und dessen
  Unmount-Verhalten nutzen, statt eigene Timer für Menüs einzuführen.
- `prefers-reduced-motion` berücksichtigen: räumliche Animationen deaktivieren.
- Bestehende Oberflächen nur innerhalb der jeweiligen Aufgabe angleichen.

## Fehler und Datenzugriffe

- Fehler an sinnvollen Grenzen behandeln und hilfreiche Rückmeldungen geben.
  Fehler nicht still verschlucken.
- Lade-, Leer- und Fehlerzustände bei asynchronen Oberflächen berücksichtigen.
- Bestehende Lösungen für Routing, Abfragen und State verwenden, bevor neue
  Mechanismen eingeführt werden.
- Eingaben an Systemgrenzen validieren. Keine Secrets oder sensiblen Daten in
  Quellcode, Logs oder Fehlermeldungen schreiben.

## Prüfung und Abschluss

- Bei UI-Änderungen die laufende Anwendung immer anhand aktueller Screenshots
  visuell prüfen. Insbesondere Padding, Abstände, Größen, Ausrichtung und
  Überlagerungen kontrollieren und vor Abschluss korrigieren. Falls die Anwendung
  nicht gestartet oder aufgenommen werden kann, diese Einschränkung klar benennen.

- Änderungen klein und auf die Aufgabe fokussiert halten.
- Änderungen eigenständig und sorgfältig in fachlich zusammenhängenden,
  nachvollziehbaren Commits sichern. Vor jedem Commit den Diff prüfen, nur
  zugehörige Änderungen aufnehmen und eine aussagekräftige Commit-Nachricht
  verwenden; fremde Änderungen nicht ungefragt mitcommitten.
- Vor jedem Commit die für die enthaltenen Änderungen erforderlichen Prüfungen
  erfolgreich abschließen. Zeitpunkt und Umfang weiterer Tests eigenständig
  nach Änderungsrisiko wählen; die folgenden Pflichtprüfungen gelten weiterhin.
- Effizient und tokensparend arbeiten: gezielt lesen, unabhängige Prüfungen
  bündeln und bereits erfolgreiche Prüfungen nur bei relevanten Änderungen oder
  neuen Erkenntnissen wiederholen. Sorgfalt und Testabdeckung nicht reduzieren.
- Verhaltensänderungen und Fehlerkorrekturen durch geeignete Tests absichern.
  Beobachtbares Verhalten testen, nicht interne Implementierungsdetails.
- Bei Änderungen an TypeScript oder React `bun run typecheck` ausführen sowie
  die betroffenen Tests mit `bun run test` (ggf. mit Dateifilter).
- Bei Build- oder Konfigurationsänderungen zusätzlich `bun run build` prüfen.
- Reine Dokumentationsänderungen benötigen keine Build- oder Testläufe.
- Änderungen am Rust-/Tauri-Code mit passenden Rust-Prüfungen validieren.
- Zum Abschluss Änderungen, ausgeführte Prüfungen und offene Einschränkungen
  knapp zusammenfassen. Nicht ausgeführte Prüfungen klar benennen.
