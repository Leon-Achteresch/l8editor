# Produkt-Roadmap bis Go-live

Stand: 11.12.2026 · Basis: `development` nach 1.4.1 · Begründungen stehen in
[decisions.md](decisions.md). Jedes Paket ist ein PR nach `development`.
Pakete eines Workstreams in der angegebenen Reihenfolge; die Workstreams laufen
parallel. Für jedes Paket gelten `AGENTS.md` und die dortigen Pflichtprüfungen.

## Ziel

l8editor bleibt vollständig Apache-2.0 und ohne Konto nutzbar. Verkauft wird
**l8editor Pro**: eine einmalige Lizenz, die in den offiziellen signierten
Builds „KI & Automatisierung" freischaltet (In-App-Agent, schreibender
MCP-Zugriff, Stapelausgabe). Der Schlüssel wird einmal online aktiviert und
danach offline geprüft. Wer selbst baut, erhält alles; bezahlt wird für fertige
Builds, Updates und Support.

## Ausgangslage (geprüft)

- `src-tauri/engine/crates/automation` hat MCP-Server (stdio), 36 Werkzeuge
  (`tools.rs`) und Dateizugriffs-Confinement (`confine.rs`). Erreichbar ist das
  heute nur über `l8engine-cli mcp` (headless oder `--bridge` zur egui-App).
  **Die Tauri-App bietet keinen MCP-Zugang**, `l8engine-cli` wird nicht
  mitgeliefert.
- Die Tauri-App hält die Sitzung in einem Thread (`src-tauri/src/l8engine.rs`,
  `Backend::headless`). `tools::run(&mut Backend, name, args)` passt dort
  direkt hinein.
- Der Steuerkanal der egui-App (`docs/control-protocol.md`) hat keine
  Authentifizierung und wird nicht übernommen.
- `src/features/ai-chat` ruft Anthropic aus dem WebView auf, der Schlüssel
  liegt im LocalStorage, der Chat entwirft nur Issues.
- `keyring` und `reqwest` sind bereits Abhängigkeiten
  (`src-tauri/src/canva/store.rs` zeigt das Keychain-Muster).
- `src-tauri/tauri.conf.json` hat `"csp": null`. macOS-Signatur ist im
  Release-Workflow vorbereitet, Windows-Authenticode fehlt.
- Die Engine kann Szenenerkennung, Auto-Trace, Warp-Stabilisierung und
  OTIO/FCPXML/EDL; im React-Editor fehlen dafür eigene Abläufe.

## Go-live-Gates

Go-live ist erreicht, wenn alle Punkte abgehakt sind.

- [ ] Agent bearbeitet ein Projekt per Sprache mit Anthropic und mit einem
      lokalen Modell (Ollama oder LM Studio); jede Antwort ist als Ganzes
      rücknehmbar (A1–A5).
- [ ] Claude Desktop und Claude Code steuern die laufende App über den lokalen
      MCP-Server; Schalter standardmäßig aus (A6–A8).
- [ ] Kein Geheimnis im WebView: API-Schlüssel und Lizenz liegen im
      OS-Schlüsselbund, CSP ist gesetzt (A2, B1).
- [ ] Lizenzprüfung arbeitet offline, Testphase und Kaufweg funktionieren im
      Testmodus des Zahlungsanbieters (B2–B4).
- [ ] macOS-Builds notarisiert, Windows-Builds Authenticode-signiert,
      Update von der Vorversion geprüft (B5).
- [ ] Landingpage mit Download, Preis, Impressum, Datenschutz und
      Lizenzbedingungen ist online (B6, B7).
- [ ] NOTICE und Drittlizenzen vollständig, Markenhinweis vorhanden (B8).
- [ ] Mindestens drei Pakete aus Workstream C ausgeliefert.
- [ ] Erstabnahme auf macOS ARM, macOS Intel und Windows nach
      `docs/desktop-releases.md` dokumentiert.

## Nutzer-Entscheidung, vorbereitet

Nichts davon wird von Agenten ausgelöst. Alles ist so vorbereitet, dass nur
der genannte Schritt fehlt.

| Thema | Vorschlag | Was der Nutzer tut |
| --- | --- | --- |
| Apple Developer ID | Vorhandene Identität aus l8db weiterverwenden (`~/Projekte/l8db/src-tauri/tauri.signing.conf.json`). Keine neuen Kosten. | Sechs `APPLE_*`-Secrets im Repo l8editor setzen. |
| Windows-Signatur | Zertifikat aus l8db weiterverwenden, falls vorhanden (`WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`). Sonst Certum Open Source Code Signing; Preis vor Kauf prüfen. | Secrets setzen oder Zertifikat kaufen. |
| MCP mit Claude Code prüfen (A7) | In l8editor unter Einstellungen → MCP einschalten und bei Claude Code „Eintragen" wählen (oder `claude mcp add l8editor -- <Pfad zur App-Binärdatei> --mcp`). Zugang ist automatisch geprüft (Relay-Tests und Binärdatei gegen laufende App). | Befehl ausführen und in Claude Code `get_project` aufrufen lassen. |
| Agenten-Evals mit echtem Modell (A9) | Einmal je Modellwechsel gegen Claude Sonnet 5.5 laufen lassen; kostet wenige Cent Anbietergebühren. Abweichende Aufgaben zeigen, wo Werkzeuge oder Prompt nachgeschärft werden müssen; Mitschnitte können die Aufnahmen ersetzen. | Befehl aus `tests/agent-evals/README.md` mit `--ignored` ausführen und den Bericht ansehen. |
| Zahlungsanbieter | Polar als Merchant of Record (übernimmt EU-Umsatzsteuer, liefert Lizenzschlüssel). Alternative: Lemon Squeezy. Gebühren vor Abschluss prüfen. | Konto anlegen, Produkt anlegen, API-Token als Secret der Website hinterlegen. |
| Preis | 49 € einmalig zum Start, danach 79 €; 12 Monate Updates enthalten, Verlängerung 29 €. 14 Tage Testphase. | Bestätigen oder ändern. |
| Domain | `l8editor.app`; Verfügbarkeit ungeprüft. | Kaufen und DNS setzen. |
| Hosting der Website | Wie l8db-website (Next.js). Die Website enthält genau eine zustandslose Funktion zur Lizenzausstellung. | Projekt anlegen, Deploy freigeben. |
| Lizenz-Signierschlüssel | Ed25519; privater Schlüssel nur als Secret der Website, öffentlicher Schlüssel im Build. | Schlüsselpaar mit dem Skript aus B2 erzeugen und hinterlegen. |
| Rechtstexte | Impressum und Datenschutz aus l8db-website anpassen; Lizenzbedingungen für Pro als Entwurf aus B7. | Final prüfen lassen und freigeben. |
| Support-Adresse | `support@<domain>` | Postfach einrichten. |
| Erster Pro-Release | Version 1.5.0 nach Abschluss aller Gates. | PR `development` → `main` freigeben. |

## Workstream A · KI & lokaler MCP

Architektur: Werkzeuge laufen ausschließlich im Engine-Thread über
`l8engine_automation::tools::run`. Der Agent und der MCP-Server nutzen
denselben Weg, dieselbe Freigabestufe und dasselbe Confinement.
Die Agentenschleife und alle Anbieteraufrufe laufen in Rust; der WebView sieht
nie einen Schlüssel.

### A1 · Werkzeugaufruf im Engine-Thread

Status: erledigt. Einstieg `agent_tools::call` (Stufe, Bestätigung, `engine:changed`).

- Pfade: `src-tauri/src/l8engine.rs`, neu `src-tauri/src/agent_tools.rs`,
  `src-tauri/src/lib.rs`.
- `Request::Tool { name, args, reply }` ruft `tools::run` auf dem bestehenden
  `Backend`. Confinement ist immer gesetzt: Lesen im Projektordner und in
  importierten Medienordnern, Schreiben im Projektordner und im gewählten
  Exportordner.
- Werkzeuge erhalten eine Stufe: `read`, `edit` (rücknehmbar), `confirm`
  (ersetzt die Sitzung, schreibt Dateien oder führt Skripte aus:
  `open_project`, `save_project`, `run_script`, `file.*`, `renderQueue.render`).
  `control`, `script_ui` und `ui_*` sind in der Tauri-App nicht verfügbar.
- Nach jedem Aufruf der Stufe `edit` oder `confirm` sendet die App das Ereignis
  `engine:changed`; der Editor lädt seinen Stand über den vorhandenen
  `l8.editorUpdate`-Weg neu.
- Akzeptanz: Rust-Tests für je ein Werkzeug pro Stufe, für einen abgelehnten
  Pfad außerhalb der Wurzeln und für ein gesperrtes Werkzeug. Ein
  Werkzeugaufruf erscheint ohne Neustart im Editor.

### A2 · Schlüssel im OS-Schlüsselbund

Status: erledigt. Der Issue-Chat ruft Anthropic bereits in Rust auf (DA03, ab A3 `ai_chat`).

- Pfade: neu `src-tauri/src/ai/keys.rs`, `src/features/ai-chat/hooks/use-anthropic-key.ts`,
  `src/features/ai-chat/AiChatKeyForm.tsx`.
- Befehle `ai_key_set`, `ai_key_status`, `ai_key_delete`. Es gibt keinen
  Befehl, der einen Schlüssel an den WebView zurückgibt. Muster:
  `src-tauri/src/canva/store.rs`.
- Ein vorhandener LocalStorage-Schlüssel wird beim ersten Start einmal
  übernommen und danach gelöscht.
- Akzeptanz: Nach Migration ist der LocalStorage-Eintrag leer; die Statusabfrage
  liefert nur „gesetzt" und die letzten vier Zeichen. Tests für Migration,
  Löschen und fehlenden Schlüsselbund.

### A3 · Anbieterschicht in Rust

Status: erledigt. Befehle `ai_chat`, `ai_models`, `ai_cancel`, `ai_profiles`, `ai_custom_endpoint_set`/`_delete` (DA05).

- Pfade: neu `src-tauri/src/ai/` (`provider.rs`, `anthropic.rs`,
  `openai_compatible.rs`, `profiles.rs`), `src/features/ai-chat/lib/anthropic.ts`
  entfällt.
- Zwei Adapter: Anthropic Messages API und OpenAI-kompatibles
  `/chat/completions`. Profile: Anthropic, Ollama (`http://localhost:11434/v1`),
  LM Studio (`http://localhost:1234/v1`), eigener Endpunkt. Lokale Profile
  brauchen keinen Schlüssel. Streaming über `tauri::ipc::Channel`.
- Modellliste je Profil über den Anbieter abfragen; Vorgabe bleibt
  `claude-sonnet-5-5`.
- Akzeptanz: Der bestehende Issue-Chat läuft unverändert über Rust. Tests gegen
  einen lokalen Testserver für Text, Werkzeugaufruf, Abbruch und Fehlerantwort
  beider Adapter. Kein Aufruf von `api.anthropic.com` mehr im Frontend.

### A4 · Agentenschleife mit Werkzeugen

Status: erledigt. Befehl `ai_agent` (Schleife in Rust, ein Undo je Antwort, DA06), Rückfragen über `ai_confirm` (DA07).

- Pfade: neu `src-tauri/src/ai/agent.rs`, `src/features/ai-chat/hooks/use-ai-chat.ts`,
  `src/features/ai-chat/types/`.
- Schleife: Modell → Werkzeugaufrufe über A1 → Ergebnis → Modell, höchstens
  24 Schritte je Antwort, jederzeit abbrechbar. Werkzeugsatz: `command_list`,
  `describe_command`, `command_run`, `command_batch`, `get_project`, `get_comp`,
  `get_layer`, `get_property`, `set_property`, `add_keyframe`, `add_effect`,
  `list_effects`, `list_fonts`, `render_preview`, `undo`. Die älteren
  Doppelnamen (`execute_command`, `list_commands`, `batch`) bleiben dem Modell
  verborgen.
- Der Issue-Entwurf wird ein Werkzeug des Agenten (`draft_issue`); es gibt
  weiterhin genau ein Chat-Panel.
- Akzeptanz: Mit aufgezeichneten Modellantworten legt der Agent eine
  Komposition mit Textebene und zwei Keyframes an. Alle Änderungen einer
  Antwort sind mit einer Aktion rücknehmbar. Abbruch hinterlässt einen
  konsistenten Stand.

### A5 · Agenten-Oberfläche

Status: erledigt. Schrittzeilen, „Rückgängig" je Antwort, Bestätigungsdialog, Profilwahl im Chat-Kopf (DA08). Offen für später: Modellwahl und Einrichtung des eigenen Endpunkts in der Oberfläche.

- Pfade: `src/features/ai-chat/` (bestehende Komponenten erweitern, eine
  Komponente pro Datei), `src/features/settings/`.
- Werkzeugschritte als kompakte Zeilen im Verlauf, „Rückgängig" je Antwort,
  Bestätigungsdialog für die Stufe `confirm` mit Werkzeugname und Parametern,
  Profilwahl über `StudioSelect`. Lade-, Leer- und Fehlerzustände vorhanden.
- Akzeptanz: Komponententests für Schrittanzeige, Bestätigen, Ablehnen und
  Anbieterfehler. Screenshots der laufenden App geprüft.

### A6 · MCP-Endpunkt in der App

Status: erledigt. Endpunkt `src-tauri/src/mcp/` mit `mcp_settings`/`mcp_set_settings`, Rückfrage-Dialog in der App-Shell, Protokoll `mcp-audit.jsonl` (DA09).

- Pfade: neu `src-tauri/src/mcp/` (`endpoint.rs`, `config.rs`, `audit.rs`),
  `src-tauri/src/l8engine.rs`.
- Bei eingeschaltetem Schalter lauscht die App auf `127.0.0.1` mit zufälligem
  Port. Port und ein zufälliges 256-Bit-Token stehen in einer Datei im
  App-Konfigurationsordner mit Rechten `0600` (Windows: nur aktueller Nutzer).
  Die erste Zeile jeder Verbindung muss das Token enthalten; sonst wird
  getrennt. Das Token wird bei jedem Einschalten neu erzeugt.
- Jede weitere Zeile ist eine MCP-Nachricht und läuft im Engine-Thread durch
  `McpServer::handle`. Werkzeuge der Stufe `confirm` warten auf den Dialog aus
  A5; ohne Antwort nach 60 Sekunden wird abgelehnt. Jeder Aufruf wird in
  `mcp-audit.jsonl` protokolliert (Zeit, Werkzeug, Stufe, Ergebnis; keine
  Inhalte).
- Akzeptanz: Tests für falsches Token, ausgeschalteten Schalter, Nur-Lesen-Modus,
  abgelehnte Bestätigung und Protokolleintrag. Schalter ist nach Installation aus.

### A7 · Stdio-Zugang `l8editor --mcp`

Status: erledigt. `src-tauri/src/mcp/relay.rs`, Prüfung von `--mcp` vor dem Tauri-Builder (DA10). Offen: manuelle Prüfung mit Claude Code (Tabelle oben) und ein Test der Release-Binärdatei unter Windows (GUI-Subsystem mit umgeleitetem stdio).

- Pfade: `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, neu
  `src-tauri/src/mcp/relay.rs`.
- Dieselbe App-Binärdatei startet mit `--mcp` ohne Fenster, liest die Datei aus
  A6 und leitet Zeilen zwischen stdin/stdout und dem Endpunkt weiter. Die
  Prüfung des Arguments steht vor dem Tauri-Builder und vor dem
  Single-Instance-Plugin (Muster: `~/Projekte/l8db/src-tauri/src/lib.rs`).
- Läuft die App nicht oder ist der Schalter aus, antwortet der Zugang mit dem
  MCP-Fehler „l8editor MCP ist deaktiviert. In l8editor unter Einstellungen
  aktivieren."
- Akzeptanz: Integrationstest `initialize` → `tools/list` → `tools/call` gegen
  eine Testinstanz. Manuell mit Claude Code geprüft
  (`claude mcp add l8editor -- <Pfad> --mcp`).

### A8 · MCP-Einstellungen und Client-Einrichtung

Status: erledigt. Einstellungen → MCP (`src/features/mcp/`, Route `/settings/mcp`), `src-tauri/src/mcp/clients.rs`, Protokoll über `mcp_audit`/`mcp_clear_audit` (DA11). Eintragen in die echten Client-Konfigurationen nur per Test mit temporären Pfaden geprüft.

- Pfade: neu `src/features/mcp/`, neu `src-tauri/src/mcp/clients.rs`, Route
  unter `src/routes/settings.*`.
- Schalter, Modus (Nur lesen / Bearbeiten), Befehlszeile zum Kopieren,
  Ein-Klick-Eintrag für Claude Desktop, Claude Code und Cursor, Protokollansicht
  mit Leeren.
- Akzeptanz: Eintragen und Entfernen verändert nur den eigenen Eintrag in der
  Client-Konfiguration (Test mit vorhandenen fremden Einträgen). Screenshots
  geprüft.

### A9 · Agenten-Evals

Status: erledigt. Zehn Aufgaben in `tests/agent-evals/tasks/`, Lauf über `src-tauri/src/ai/evals.rs` gegen die echte Engine, CI-Job `agent-evals` mit Bericht in der Zusammenfassung (DA12). Offen: Lauf gegen ein echtes Modell (Tabelle oben).

- Pfade: neu `tests/agent-evals/`, `.github/workflows/validate.yml` (nur der
  Teil ohne Netz).
- Zehn feste Aufgaben (z. B. „Titel einblenden", „Ebene 2 s später starten")
  mit Prüfung des Projektstands statt des Wortlauts. Lauf gegen aufgezeichnete
  Antworten in CI; Lauf gegen echte Modelle nur manuell.
- Akzeptanz: CI-Lauf grün; Bericht nennt je Aufgabe bestanden oder Abweichung.

### A10 · Editor-Kontext für den Agenten

Status: erledigt. `src-tauri/src/ai/context.rs` liest vor jedem Modellaufruf `get_state` und `get_comp` (Eigenschaftspfade über `layer.tree`) im Engine-Thread und hängt „Aktueller Stand" an den Systemprompt; ist der Stand nicht lesbar, steht dort der Fehler und die Antwort läuft weiter. Evals `color-selected-layer` und `keyframe-at-playhead` (DA15).

- Pfade: `src-tauri/src/ai/agent.rs`, `src-tauri/src/ai/agent_prompt.rs`, neu
  `src-tauri/src/ai/context.rs`, `tests/agent-evals/tasks/`.
- Vor jedem Modellaufruf einer Antwort liest die Schleife den Editor-Stand über
  `get_state` (Stufe `read`, im Engine-Thread über `tools::run`) und hängt einen
  kurzen Abschnitt „Aktueller Stand" an den Systemprompt: aktive Komposition
  (Id, Name, Größe, Dauer), Zeitmarke, ausgewählte Ebenen (Id, Name),
  ausgewählte Eigenschaften und Keyframes. Höchstens 20 Einträge je Liste,
  danach nur die Anzahl.
- `get_state` bleibt dem Modell verborgen; der Werkzeugsatz ändert sich nicht.
  Der Prompt sagt, dass sich „diese Ebene", „hier" und „jetzt" auf Auswahl und
  Zeitmarke beziehen.
- Ohne offene Komposition steht im Abschnitt nur „Keine Komposition offen".
- Akzeptanz: Zwei neue Evals („Ausgewählte Ebene rot färben", „Keyframe an der
  Zeitmarke setzen") bestehen gegen Aufnahmen und scheitern ohne Agent. Rust-Test
  für den Abschnitt mit und ohne Auswahl sowie für die Kürzung.

### A11 · Modellwahl und eigener Endpunkt in der Oberfläche

- Pfade: `src/features/ai-chat/` (neu `AiModelSelect.tsx`,
  `AiChatEndpointForm.tsx`, `hooks/use-ai-profile.ts`, `hooks/use-custom-endpoint.ts`),
  `src-tauri/src/ai/profiles.rs` nur bei Bedarf.
- Modellwahl über `StudioSelect` in der Kopfleiste des Chats neben der
  Profilwahl, gespeist aus `ai_models`. Die Wahl wird je Profil gespeichert;
  fehlt das gespeicherte Modell in der Liste, gilt die Vorgabe (Anthropic:
  `claude-sonnet-5-5`, sonst das erste gemeldete Modell).
- „Eigener Endpunkt" steht immer in der Profilwahl. Ist er nicht eingerichtet,
  zeigt das Panel an der Stelle des Schlüsselformulars ein Formular mit Adresse
  und optionalem Schlüssel (`ai_custom_endpoint_set`); „Entfernen" ruft
  `ai_custom_endpoint_delete`. Der Schlüssel wird nie zurückgegeben.
- Lade-, Leer- und Fehlerzustand der Modellliste (Server nicht erreichbar, kein
  Modell geladen) mit „Erneut versuchen".
- Akzeptanz: Komponententests für Modellwechsel, gespeicherte Wahl je Profil,
  Einrichten und Entfernen des Endpunkts, ungültige Adresse und nicht
  erreichbaren Server. Screenshots der laufenden App geprüft.

### A12 · Vorschaubild für das Modell

- Pfade: `src-tauri/src/ai/provider.rs`, `agent.rs`, `anthropic.rs`,
  `openai_compatible.rs`, `evals.rs`, `src/features/ai-chat/AiToolStep.tsx`,
  `src/features/ai-chat/types/ai-chat.ts`.
- Heute verwirft `reply_text` das PNG von `render_preview`; das Modell sieht nur
  die Bildinfo. Neu trägt `tool_result` ein optionales Bild (PNG, Base64).
- Der Anthropic-Adapter sendet es als Bildblock im `tool_result`. Der
  OpenAI-kompatible Adapter sendet nur die Bildinfo mit dem Hinweis „Bild nicht
  übermittelt" (DA14).
- Für den Agenten ist `max_side` auf höchstens 768 begrenzt. Je Anfrage gehen
  nur die zwei jüngsten Bilder an das Modell; ältere werden durch ihre Bildinfo
  ersetzt.
- Die Schrittzeile von `render_preview` zeigt das Bild als Miniatur.
- Der Prompt verlangt nach sichtbaren Änderungen genau eine Kontrolle mit
  `render_preview`.
- Akzeptanz: Rust-Tests gegen den Testserver: Anthropic-Anfrage enthält den
  Bildblock, OpenAI-kompatible Anfrage nicht; das dritte Bild verdrängt das
  erste. Ein Eval mit `render_preview` läuft gegen Aufnahmen. Komponententest
  für die Miniatur, Screenshot geprüft.

### A13 · Lange Gespräche

- Abhängig von A12.
- Pfade: `src-tauri/src/ai/agent.rs`, neu `src-tauri/src/ai/history.rs`,
  `anthropic.rs`, `openai_compatible.rs`, `http.rs`,
  `src/features/ai-chat/hooks/use-ai-chat.ts`.
- Vor jedem Modellaufruf kürzt Rust den Verlauf: Werkzeugergebnisse aus Antworten
  vor den letzten beiden Nutzernachrichten, die länger als 2 000 Zeichen sind,
  werden durch die ersten 500 Zeichen und den Hinweis „gekürzt, bei Bedarf neu
  lesen" ersetzt. Der Verlauf im Frontend bleibt vollständig.
- Der Anthropic-Adapter setzt `cache_control` auf Systemprompt, Werkzeugliste
  und die letzte Nachricht vor der neuen.
- Meldet der Anbieter ein überschrittenes Kontextfenster, zeigt der Chat „Das
  Gespräch ist zu lang für dieses Modell." mit der Aktion „Neues Gespräch".
- Akzeptanz: Rust-Tests für die Kürzung (alte lange Ergebnisse gekürzt, jüngste
  unverändert, `tool_use`/`tool_result`-Paare bleiben vollständig), für
  `cache_control` in der Anfrage und für die Fehlermeldung beider Adapter.
  Alle Evals bleiben grün.

### A14 · Startvorschläge im leeren Chat

- Abhängig von A10.
- Pfade: `src/features/ai-chat/AiChatConversation.tsx`, neu
  `AiChatSuggestions.tsx`, `lib/suggestions.ts`, `types/`.
- Der Leerzustand zeigt vier Vorschläge als Buttons (`ui/button`), passend zum
  Stand: ohne Komposition z. B. „Komposition 1080p mit Titel anlegen", mit
  ausgewählter Ebene z. B. „Auswahl weich einblenden". Ein Klick füllt das
  Eingabefeld, sendet aber nicht.
- Die Vorschläge sind eine feste Liste im Code; es gibt keine Verwaltung
  eigener Vorlagen.
- Erscheinen und Verschwinden mit den vorhandenen Motion-Helfern,
  `prefers-reduced-motion` beachtet.
- Akzeptanz: Komponententests für die Auswahl der Vorschläge je Stand und für
  das Füllen des Eingabefelds. Jeder Vorschlag ist als Eval-Aufgabe vorhanden
  oder wird als solche ergänzt. Screenshots geprüft.

Nach A10–A14 ist Workstream A abgeschlossen (Einschätzung Fable): ein eigenes
Paket „mehr Werkzeuge" entfällt, weil `command_run`/`command_batch` schon alle
Engine-Befehle erreichen und Lücken erst der Eval-Lauf gegen ein echtes Modell
zeigt (Nutzer-Schritt).

## Workstream B · Go-live

### B1 · Produktionshärtung

- Pfade: `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`,
  `src-tauri/src/lib.rs`, neu `scripts/production-check.mjs`,
  `.github/workflows/validate.yml`.
- CSP setzen (kein `unsafe-inline` für Skripte, `connect-src` nur `ipc:` und
  der Update-Endpunkt; Anbieteraufrufe laufen nach A3 in Rust). Ungenutzten
  Befehl `greet` entfernen. Prüfskript bricht den Build bei fehlender CSP ab.
- Abhängig von A3.
- Akzeptanz: `bun run build` und App-Start mit CSP ohne Konsolenfehler;
  Prüfskript läuft in CI.

### B2 · Offline-Lizenzprüfung

- Pfade: neu `src-tauri/src/license/` (`verify.rs`, `store.rs`, `trial.rs`),
  neu `scripts/license-keygen.mjs`, `scripts/lib/`.
- Lizenz = signiertes JSON (`product`, `email`, `issued`, `updatesUntil`),
  Ed25519, öffentlicher Schlüssel im Build. Gültig, wenn die Signatur stimmt und
  das Build-Datum nicht nach `updatesUntil` liegt. Ablage im OS-Schlüsselbund.
  Testphase 14 Tage ab erstem Start. Ohne öffentlichen Schlüssel im Build
  (Eigenbau) ist Pro freigeschaltet.
- Akzeptanz: Tests für gültig, manipuliert, abgelaufenes Update-Fenster mit
  älterem Build (bleibt gültig), abgelaufene Testphase und Eigenbau. Keine
  Netzwerkzugriffe in der Prüfung.

**Status:** Implementiert auf `feat/b2-offline-license`; Rust-Prüfungen und
Build sind grün. Die vier Frontend-Dateien, die im Gesamtlauf fehlschlugen,
bestanden isoliert. Nutzeraktion: Lizenzschlüsselpaar erzeugen und Schlüssel
sicher hinterlegen (siehe [go-live-checklist.md](go-live-checklist.md)).

### B3 · Pro-Schranke und Lizenzoberfläche

- Pfade: neu `src/features/license/`, `src/features/settings/`,
  `src-tauri/src/agent_tools.rs`, `src-tauri/src/mcp/endpoint.rs`.
- Pro schaltet frei: In-App-Agent, MCP-Stufen `edit` und `confirm`, später die
  Stapelausgabe aus C6. Frei bleiben: gesamte Bearbeitung, jeder Export,
  MCP-Stufe `read`. Die Schranke sitzt in Rust, nicht nur in der Oberfläche.
- Einstellungsseite: Status, Schlüssel eingeben, Lizenzdatei laden, Kauf-Link.
- Abhängig von A1, A6, B2.
- Akzeptanz: Ohne Lizenz nach der Testphase liefert ein `edit`-Werkzeug einen
  klaren Fehler mit Kaufhinweis; Lesen und Export funktionieren weiter.

### B4 · Lizenzausstellung auf der Website

- Pfade: neues Repository `l8editor-website`, `app/api/license/route.ts`.
- Zustandslose Funktion: nimmt den Schlüssel des Zahlungsanbieters, prüft ihn
  dort, gibt die signierte Lizenz zurück. Die App ruft sie einmal bei der
  Aktivierung auf; eine Seite bietet dasselbe als Datei-Download für Rechner
  ohne Netz.
- Der Anbieter ist hinter einer Schnittstelle gekapselt; die App kennt nur das
  signierte Format aus B2.
- Akzeptanz: Tests mit nachgebildetem Anbieter für gültig, ungültig, erstattet.
  Ende-zu-Ende im Testmodus des Anbieters, sobald das Konto besteht.

### B5 · Signierte Releases

- Pfade: `.github/workflows/desktop-release.yml`, `scripts/lib/`,
  `docs/desktop-releases.md`.
- Windows-Authenticode-Schritt aus l8db übernehmen
  (`~/Projekte/l8db/.github/workflows/release.yml`, Schritt
  „Importiere Windows-Signierzertifikat"). Ohne Secrets bleibt der heutige
  unsignierte Weg erhalten. Der Verify-Job prüft Notarisierung und
  Authenticode, wenn die Secrets vorhanden sind. Öffentlichen Lizenzschlüssel
  als Build-Variable einbinden.
- Akzeptanz: Workflow läuft ohne Secrets unverändert grün; mit Secrets schlägt
  der Verify-Job bei unsigniertem Artefakt fehl.

### B6 · Landingpage

- Pfade: neues Repository `l8editor-website`, lokal vorbereitet, kein Deploy.
- Aus `~/Projekte/l8db-website` übernehmen: Gerüst, `components/landing/`
  (Hero, Feature-Raster, Download, Fußzeile), `app/(legal)/`, `sitemap.ts`,
  `robots.ts`. Inhalte: KI-Bearbeitung, MCP, Export, Preis, Download je
  Plattform aus den GitHub Releases.
- Akzeptanz: `next build` grün, Seiten lokal per Screenshot geprüft,
  Download-Links zeigen auf das neueste Release.

### B7 · Rechtstexte als Entwurf

- Pfade: `l8editor-website/app/(legal)/`, neu `docs/product/license-terms.md`.
- Impressum und Datenschutz an l8editor angepasst (App ohne Telemetrie;
  Netzwerkzugriffe: Updates, gewählter KI-Anbieter, Lizenzaktivierung).
  Lizenzbedingungen für Pro: Einzelperson, Geräte, Update-Zeitraum, Erstattung.
- Akzeptanz: Jeder Text trägt den Vermerk „Entwurf, nicht geprüft"; offene
  Angaben sind als Liste für den Nutzer aufgeführt.

### B8 · Lizenzen und Marke

- Pfade: `NOTICE`, `docs/third-party/`, neu `scripts/third-party-licenses.mjs`,
  neu `TRADEMARK.md`, `README.md`.
- Drittlizenzen für Frontend und Rust automatisch erzeugen (Muster:
  `~/Projekte/l8db/scripts/third-party-licenses.mjs`). Markenhinweis: Code frei
  nach Apache-2.0, Name und Logo nur für offizielle Builds.
- Akzeptanz: Skript läuft in CI und schlägt bei unbekannter oder
  Copyleft-Lizenz fehl.

### B9 · Paketkanäle

- Pfade: neu `packaging/` (Homebrew, winget), neu
  `.github/workflows/release-followup.yml`.
- Aus `~/Projekte/l8db/packaging/` und `scripts/update-packaging.mjs`
  übernehmen. Einreichung bei den Kanälen bleibt Nutzer-Entscheidung.
- Akzeptanz: Manifeste werden aus einem Release erzeugt und validiert; kein
  automatischer Push in fremde Repositories.

## Workstream C · Features aus Open Source

Regel: Aus GPL-Projekten (Kdenlive, Shotcut, Olive, Glaxnimate, Friction,
Natron, Blender) nur Ideen, kein Code und keine Assets. Remotion hat eine
eigene, nicht freie Lizenz und zählt ebenso. Aus MIT/BSD/Apache-Quellen
(Motion Canvas, OpenTimelineIO) nur mit Eintrag in `NOTICE`. Vor jedem Paket
prüfen, ob die Engine den Befehl schon hat; dann nur den Ablauf im Editor
bauen.

| Nr. | Paket | Vorbild | Engine heute | Arbeit |
| --- | --- | --- | --- | --- |
| C1 | Szenenerkennung → Schnitte | Kdenlive, Blender VSE | `cmd/scene_detect.rs` (`detect`-Vorschau, vorgegebene `cuts`) | Ablauf im Editor |
| C2 | Bild vektorisieren | Glaxnimate „Trace Bitmap" | `layer.autoTrace` | Ablauf im Editor |
| C3 | Stabilisieren | Kdenlive, Shotcut | `warp.analyze`, `warp.status`, `warp.cancel` | Ablauf im Editor mit Fortschritt |
| C4 | Untertitel aus Sprache | Kdenlive, Shotcut | SRT-Import vorhanden (N06) | Transkription über A3 |
| C5 | Lautheit messen und angleichen | Kdenlive, Shotcut | nicht vorhanden | Messung nach ITU-R BS.1770 neu |
| C6 | Varianten aus CSV rendern | Remotion, Motion Canvas | Essential Graphics, Queue, Varianten (N01) | Ablauf im Editor, Pro |
| C7 | Schnittlisten-Austausch | OpenTimelineIO | `crates/interchange` | Import/Export-Dialog |
| C8 | Animiertes SVG exportieren | Friction, Glaxnimate | SVG nur Import | Export neu |

### C1 · Szenenerkennung

- Pfade: `src/editor/timeline/`, `src/editor/hooks/`.
- Auf einer Videoebene „Szenen erkennen": Vorschau der Schnittpunkte, dann
  Teilen in Ebenen oder Setzen von Markern. Die Analyse kann ohne Projektänderung
  laufen und vorgegebene Schnittpunkte beim Anwenden wiederverwenden.
- Akzeptanz: Ein Undo-Schritt; Abbruch ändert nichts; Test mit festem
  Engine-Ergebnis.

### C2 · Bild vektorisieren

- Pfade: `src/editor/inspector/` oder vorhandenes Ebenenmenü, `src/editor/hooks/`.
- Aus einer Bildebene eine Formebene erzeugen, Schwellwert und Toleranz mit
  Vorschau.
- Akzeptanz: Ergebnis ist eine bearbeitbare Formebene; Test für
  Parameterweitergabe und Fehlerfall.

### C3 · Stabilisieren

- Pfade: `src/editor/effects/`, `src-tauri/src/tracking_requests.rs` (Abbruch
  wiederverwenden).
- Analyse mit Fortschritt und Abbruch, danach Stärke und Zuschnitt einstellbar.
- Akzeptanz: Abbruch beendet die Analyse; Fortschritt sichtbar; Ergebnis
  rücknehmbar.

### C4 · Untertitel aus Sprache

- Pfade: neu `src-tauri/src/ai/transcribe.rs`, `src/editor/` (vorhandener
  Untertitel-Import).
- Audio der aktiven Komposition an `/audio/transcriptions` des gewählten
  OpenAI-kompatiblen Profils senden (lokaler Server möglich), SRT in den
  vorhandenen Import geben. Keine neue native Abhängigkeit.
- Abhängig von A3. Ohne passendes Profil erklärt die Oberfläche, was fehlt.
- Akzeptanz: Test mit Testserver; Vorschau und bestätigter Import wie bei N06.

### C5 · Lautheit

- Pfade: neu im Engine-Workspace (Messung), `src/editor/export/`.
- Integrierte Lautheit in LUFS messen, Ziele −14 (Social) und −23 (Sendung),
  Angleichen als Pegeländerung beim Export. Umsetzung aus der Norm, keine
  fremde Bibliothek.
- Akzeptanz: Messwerte der Referenzsignale aus EBU Tech 3341 innerhalb
  ±0,1 LU.

### C6 · Varianten aus CSV

- Pfade: `src/editor/export/`, `src/editor/project/`.
- Eine Vorlage mit Essential-Graphics-Feldern, eine CSV, je Zeile ein
  Renderauftrag mit eingefrorenem Stand. Löst das Entscheidungstor F03 ab.
- Akzeptanz: Zehn Zeilen ergeben zehn Aufträge mit geprüften Zielpfaden;
  Überlauf von Text wird vor dem Rendern gemeldet.

### C7 · Schnittlisten-Austausch

- Pfade: `src/editor/project/`, `src/editor/export/ProjectExportDialog.tsx`.
- OTIO, FCPXML und EDL im Import- und Exportdialog anbieten; Bericht über
  nicht übertragene Ebenen.
- Akzeptanz: Rundlauf einer Beispielsequenz mit Schnitt, Blende und Marker.

### C8 · Animiertes SVG

- Pfade: `src-tauri/engine/crates/svg/`, `src/editor/export/`.
- Formebenen mit Transform- und Pfad-Keyframes als SVG mit SMIL ausgeben;
  Warnliste für nicht unterstützte Merkmale wie beim Lottie-Export.
- Akzeptanz: Referenzdateien rendern im Browser bildgleich zu drei
  Prüfzeitpunkten.

Nicht übernommen: OpenFX-Host (Natron; braucht `unsafe`-FFI), Knoteneditor
(Olive, Natron; anderes Bedienmodell), Stock-Medien-Suche (Kdenlive; fremde
Nutzungsbedingungen und Schlüssel), Multicam (kein Bedarf im
Motion-Design-Fokus).

## Übernahmen aus eigenen Projekten

Alle Quellen sind eigener Code des Nutzers (l8db: Apache-2.0); Übernahme ohne
NOTICE-Pflicht. Anpassen statt kopieren, wo l8editor schon ein Muster hat.

| Zweck | Quelle | Ziel |
| --- | --- | --- |
| `--mcp`-Start vor dem Tauri-Builder | `~/Projekte/l8db/src-tauri/src/lib.rs` (Argumentprüfung), `src-tauri/src/mcp/mod.rs` | A7 |
| Schalter, Konfiguration, Prüfprotokoll | `~/Projekte/l8db/src-tauri/src/mcp/config.rs` (`enabled`, `mcp-audit.jsonl`) | A6 |
| Fehlertext bei deaktiviertem MCP | `~/Projekte/l8db/src-tauri/src/mcp/server.rs` | A7 |
| Eintrag in Claude Desktop, Claude Code, Cursor | `~/Projekte/l8db/src-tauri/src/mcp/clients.rs` | A8 |
| Rückfrage an den Nutzer aus einem MCP-Aufruf | `~/Projekte/l8db/src-tauri/src/mcp/choice.rs` | A6 |
| MCP-Einstellungsseite | `~/Projekte/l8db/src/features/mcp/` (`mcp-clients-section.tsx`, `mcp-command-box.tsx`, `mcp-audit-section.tsx`) | A8 |
| Anbieter, Endpunkte, Streaming | `~/Projekte/l8db/src-tauri/src/ai/byok.rs`, `ai/types.rs`, `ai/harness.rs` | A3, A4 |
| Schlüsselbund-Zugriff | `~/Projekte/l8db/src-tauri/src/db/secrets.rs`; in l8editor `src-tauri/src/canva/store.rs` | A2, B2 |
| Evals | `~/Projekte/OpenExecutive/evals/run_evals.py`, `evals/judges/` | A9 |
| CSP-Prüfung vor Release | `~/Projekte/l8db/scripts/production-check.mjs` | B1 |
| Windows-Signatur im Workflow | `~/Projekte/l8db/.github/workflows/release.yml` | B5 |
| macOS-Signierkonfiguration | `~/Projekte/l8db/src-tauri/tauri.signing.conf.json`, `src-tauri/Entitlements.plist` | B5 |
| Drittlizenz-Bericht | `~/Projekte/l8db/scripts/third-party-licenses.mjs` | B8 |
| Paketkanäle | `~/Projekte/l8db/packaging/`, `scripts/update-packaging.mjs`, `.github/workflows/release-followup.yml` | B9 |
| Landingpage und Rechtsseiten | `~/Projekte/l8db-website/components/landing/`, `app/(legal)/`, `app/sitemap.ts` | B6, B7 |

Nicht vorhanden in den eigenen Projekten: Lizenzschlüssel oder Verkauf einer
Desktop-App. `l8db/src-tauri/src/payments/` verwaltet Stripe für fremde
Backends und ist kein Muster für B2–B4.

## Reihenfolge

1. A1, A2, B2 und C1 parallel starten; sie berühren getrennte Pfade.
2. A3 → A4 → A5 sowie A6 → A7 → A8.
3. B1 nach A3, B3 nach A1/A6/B2.
4. B4–B7 warten auf die Nutzer-Entscheidungen, werden aber lokal fertig
   vorbereitet.
