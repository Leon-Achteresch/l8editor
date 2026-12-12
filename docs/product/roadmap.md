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

Go-live ist erreicht, wenn alle Punkte abgehakt sind. Unter jedem Punkt steht
der Ist-Stand des Tages-Reviews vom 11.12.2026, 22:55 (erfüllt / offen / wartet
auf Nutzer-Entscheidung). Ein Haken wird erst gesetzt, wenn auch der
Nutzer-Schritt erledigt ist.

- [ ] Agent bearbeitet ein Projekt per Sprache mit Anthropic und mit einem
      lokalen Modell (Ollama oder LM Studio); jede Antwort ist als Ganzes
      rücknehmbar (A1–A5).
      Ist: im Code erfüllt (A1–A5 gemergt, beide Adapter gegen Testserver
      geprüft). Offen: ein Lauf mit echtem Ollama oder LM Studio in B10.
- [ ] Claude Desktop und Claude Code steuern die laufende App über den lokalen
      MCP-Server; Schalter standardmäßig aus (A6–A8).
      Ist: im Code erfüllt (A6–A8 gemergt). Wartet auf Nutzer: Prüfung mit
      Claude Code. Offen: `--mcp` mit der Windows-Release-Binärdatei (B10).
- [ ] Kein Geheimnis im WebView: API-Schlüssel und Lizenz liegen im
      OS-Schlüsselbund, CSP ist gesetzt (A2, B1).
      Ist: im Code erfüllt (12.12.2026): Schlüssel und Lizenz im
      Schlüsselbund (A2, B2), CSP gesetzt und im Build geprüft (B1).
- [ ] Lizenzprüfung arbeitet offline, Testphase und Kaufweg funktionieren im
      Testmodus des Zahlungsanbieters (B2–B4).
      Ist (12.12.2026): B2 und B3 gemergt; B4 lokal fertig (PR #32, Website
      ohne Remote). Wartet auf Nutzer: Zahlungsanbieter, Preis,
      Lizenzschlüsselpaar, Domain.
- [ ] macOS-Builds notarisiert, Windows-Builds Authenticode-signiert,
      Update von der Vorversion geprüft (B5).
      Ist: offen. B5 nicht begonnen. Wartet auf Nutzer: `APPLE_*`-Secrets und
      Windows-Zertifikat.
- [ ] Landingpage mit Download, Preis, Impressum, Datenschutz und
      Lizenzbedingungen ist online (B6, B7).
      Ist (12.12.2026): B7 als Entwurf erledigt, B6 lokal erledigt (Website
      ohne Remote). Wartet auf Nutzer: Domain, Hosting, Prüfung der
      Rechtstexte.
- [ ] NOTICE und Drittlizenzen vollständig, Markenhinweis vorhanden (B8).
      Ist: im Code erfüllt (B8). Wartet auf Nutzer: rechtliche Prüfung des
      Berichts.
- [ ] Mindestens drei Pakete aus Workstream C ausgeliefert.
      Ist (12.12.2026): im Code erfüllt, C1 (#10), C2 (#27) und C3 (#28)
      gemergt. Stream A übernimmt C6, C7, C10, C9, C11 (Codex-Pause bis 31.12.).
- [ ] Erstabnahme auf macOS ARM, macOS Intel und Windows nach
      `docs/desktop-releases.md` dokumentiert.
      Ist: offen. Protokoll (`docs/product/acceptance.md`) und Smoke-Test
      laufen (B10). Die Abnahme selbst braucht signierte Builds und damit die
      Secrets des Nutzers.

Merges ohne Remote-CI (12.12.2026): #27, #28, #30, #31, #32, #29, #33, #34, #35, #36 und #37 wurden nach
`development` gemergt, während GitHub Actions wegen der Abrechnung nicht
startete. Nachweis war ein lokaler Lauf der CI-Schritte (typecheck, test,
build, `cargo test --lib` mit `ai::evals`, clippy, bei Engine-Änderungen
`l8engine-engine`), festgehalten als Kommentar mit Commit-SHA im PR. Der
Windows-Job lief nicht. Nach Klärung der Abrechnung muss die CI einmal auf
`development` nachlaufen, bevor etwas nach `main` geht.

## Nutzer-Entscheidung, vorbereitet

Nichts davon wird von Agenten ausgelöst. Alles ist so vorbereitet, dass nur
der genannte Schritt fehlt.

Reihenfolge für den Nutzer nach Wartezeit (Review 11.12.2026): zuerst
Windows-Zertifikat, Zahlungsanbieter und Rechtstexte, weil dort eine Prüfung
durch Dritte mehrere Tage dauern kann; dann Domain und Hosting; die Secrets und
das Schlüsselpaar sind Minuten. B4, B5 und B6 sind ohne diese Schritte nur bis
zum Testlauf fertigzustellen.

| Thema | Vorschlag | Was der Nutzer tut |
| --- | --- | --- |
| Apple Developer ID | Vorhandene Identität aus l8db weiterverwenden (`~/Projekte/l8db/src-tauri/tauri.signing.conf.json`). Keine neuen Kosten. | Sechs `APPLE_*`-Secrets im Repo l8editor setzen. |
| Windows-Signatur | Zertifikat aus l8db weiterverwenden, falls vorhanden (`WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`). Sonst Certum Open Source Code Signing; Preis vor Kauf prüfen. | Secrets setzen oder Zertifikat kaufen. |
| MCP mit Claude Code prüfen (A7) | In l8editor unter Einstellungen → MCP einschalten und bei Claude Code „Eintragen" wählen (oder `claude mcp add l8editor -- <Pfad zur App-Binärdatei> --mcp`). Zugang ist automatisch geprüft (Relay-Tests und Binärdatei gegen laufende App). | Befehl ausführen und in Claude Code `get_project` aufrufen lassen. |
| Agenten-Evals mit echtem Modell (A9) | Einmal je Modellwechsel gegen Claude Sonnet 5.5 laufen lassen; kostet wenige Cent Anbietergebühren. Abweichende Aufgaben zeigen, wo Werkzeuge oder Prompt nachgeschärft werden müssen; Mitschnitte können die Aufnahmen ersetzen. | Befehl aus `tests/agent-evals/README.md` mit `--ignored` ausführen und den Bericht ansehen. |
| Zahlungsanbieter | Polar als Merchant of Record (übernimmt EU-Umsatzsteuer, liefert Lizenzschlüssel). Alternative: Lemon Squeezy. Gebühren vor Abschluss prüfen. | Konto anlegen, Produkt anlegen, API-Token als Secret der Website hinterlegen. |
| Preis | 49 € einmalig zum Start, danach 79 €; 12 Monate Updates enthalten, Verlängerung 29 €. 14 Tage Testphase. | Bestätigen oder ändern. |
| Domain | `l8editor.app`; Verfügbarkeit ungeprüft. | Kaufen und DNS setzen. |
| Drittlizenzen (B8) | Bericht umfasst Rust/npm-Abhängigkeiten und eingebettete Engine-Hinweise. MPL-2.0 und OFL-Ausnahmen sind namentlich beschränkt (D30). | Bericht und Quellhinweise mit Rechtsberatung prüfen, besonders MPL-Quellbereitstellung und Änderungen an MPL-Dateien. |
| Hosting der Website | Wie l8db-website (Next.js). Die Website enthält genau eine zustandslose Funktion zur Lizenzausstellung. | Projekt anlegen, Deploy freigeben. |
| Lizenz-Signierschlüssel | Ed25519; privater Schlüssel nur als Secret der Website, öffentlicher Schlüssel im Build. | Schlüsselpaar mit dem Skript aus B2 erzeugen und hinterlegen. |
| Rechtstexte | Entwürfe aus B7: `docs/product/imprint.md`, `privacy.md`, `license-terms.md`; offene Angaben stehen am Ende jeder Datei. | Offene Angaben ausfüllen, prüfen lassen und freigeben. |
| Support-Adresse | `support@<domain>` | Postfach einrichten. |
| Missbrauchsschutz der Lizenzausstellung (B4) | Bei Polar ein Aktivierungslimit je Schlüssel setzen und `/api/license` beim Hosting drosseln; Erstattungen nach der Aktivierung bleiben ohne Wirkung auf die App (D04). | Limit und Drosselung festlegen oder bewusst verzichten. |
| Abnahme auf drei Plattformen (B10) | Protokoll aus B10 auf macOS ARM, macOS Intel und Windows abarbeiten; enthält die Prüfung mit einem lokalen Modell und `--mcp` unter Windows. Setzt signierte Builds voraus. | Protokoll je Plattform ausfüllen oder einem Agenten mit Gerätezugriff freigeben. |
| GitHub Actions (seit 12.12.2026) | Jobs starten nicht: „recent account payments have failed or your spending limit needs to be increased". Merges nach `development` erfolgen bis dahin mit lokalem Nachweis (siehe Go-live-Gates); vor `main` muss die CI nachlaufen. | Zahlung bzw. Ausgabenlimit unter GitHub → Billing & plans prüfen. |
| Repository öffentlich (B6) | Updates (`latest.json`) und Download-Links der Website lesen GitHub ohne Anmeldung; das geht nur mit öffentlichem Repository. | Vor dem Go-live auf öffentlich stellen. |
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

Status: erledigt. `AiModelSelect` neben der Profilwahl, Liste aus `ai_models` mit Lade-, Leer- und Fehlerzustand und „Erneut versuchen“ (`AiChatNotice`, `hooks/use-ai-models.ts`); Wahl je Profil in `localStorage`, Vorgabe bei fehlendem Modell. „Eigener Endpunkt“ steht immer in der Profilwahl, `AiChatEndpointForm` prüft die Adresse vor `ai_custom_endpoint_set`, „Endpunkt entfernen“ in der Kopfleiste (`hooks/use-custom-endpoint.ts`). Der Titel „KI-Chat“ ist nur noch für Screenreader sichtbar (DA18). Rust unverändert. Screenshots der laufenden App mit Test-Server für `/v1/models` geprüft.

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

Status: erledigt. `tool_result` trägt ein optionales PNG (`image`, Base64). `EngineTools` begrenzt `max_side` von `render_preview` auf 768 und gibt das Bild mit; je Anfrage gehen nur die zwei jüngsten Bilder mit (`recent_images`), ältere bleiben als Bildinfo. Anthropic sendet einen Bildblock im `tool_result`, der OpenAI-kompatible Adapter die Bildinfo mit „(Bild nicht übermittelt)“ (DA14). Prompt verlangt nach sichtbaren Änderungen genau eine Kontrolle. Miniatur in `AiToolStep`. Eval `scale-title-and-check` (13 Aufgaben). In der laufenden App mit lokalem Testserver geprüft.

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
- Status: erledigt 12.12.2026. `ai/history.rs` kürzt vor jedem Aufruf alte
  Werkzeugergebnisse über 2 000 Zeichen auf 500 plus Hinweis; Paare bleiben
  vollständig, der Verlauf im Frontend unverändert. Anthropic setzt
  `cache_control` auf System, letztes Werkzeug und die Nachricht vor der neuen.
  Beide Adapter melden ein überschrittenes Kontextfenster einheitlich; der Chat
  bietet dann „Neues Gespräch" statt „Erneut versuchen". Evals grün.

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
- Status: erledigt 12.12.2026. Der Editor meldet seinen Stand (`leer`,
  `Komposition`, `Auswahl`) über `src/stores/editor-stage-store.ts`; der leere
  Chat zeigt je Stand vier Vorschläge aus `lib/suggestions.ts`, ein Klick füllt
  und fokussiert das Eingabefeld. Jeder Vorschlag entspricht wörtlich einer
  Eval-Aufgabe; sechs neue Aufgaben (14–19), 19 von 19 bestanden. Screenshot
  offen: Der Bildschirm war beim Prüfen gesperrt.

Nach A10–A14 ist Workstream A abgeschlossen (Einschätzung Fable): ein eigenes
Paket „mehr Werkzeuge" entfällt, weil `command_run`/`command_batch` schon alle
Engine-Befehle erreichen und Lücken erst der Eval-Lauf gegen ein echtes Modell
zeigt (Nutzer-Schritt).

Bestätigt 12.12.2026 (Fable): Workstream A ist mit A1–A14 fachlich
abgeschlossen, sobald #30 und #31 gemergt sind; kein weiteres Paket vor dem
Go-live. Rest: A14-Screenshot nachholen. Nach dem Go-live denkbar: Verlauf des
KI-Chats über einen Neustart behalten (heute nur im React-State).

## Workstream B · Go-live

### B1 · Produktionshärtung

Status: erledigt. CSP in `src-tauri/tauri.conf.json` (DA16), `scripts/production-check.mjs` bricht `bun run build` ohne strenge CSP ab und läuft damit in CI und vor jedem Tauri-Build. `greet` und `src/greeting/` entfernt. Canva-Exporte lädt jetzt Rust statt der WebView. Debug-Build mit CSP gestartet (Startseite, neues Projekt), Browser mit gleicher CSP ohne Verstoß.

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
- Status: erledigt 12.12.2026 durch Stream A (Übernahme nach D27). Schranke in
  `src-tauri/src/license/entitlement.rs`; `ai_agent` und alle MCP-Stufen außer
  `read` prüfen sie, MCP protokolliert die Ablehnung als `locked`. Testphase
  startet beim ersten Statusabruf. Eigenbauten ohne öffentlichen Schlüssel
  bleiben frei (D31). Oberfläche unter Einstellungen → Lizenz, im KI-Chat ein
  Hinweis mit Link dorthin. Kauf-Link ist Platzhalter bis B4 und Domain.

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
- Status: lokal erledigt 12.12.2026 durch Stream A. Website
  `~/Projekte/l8editor-website` (lokales Repository ohne Remote, Commit
  „Issue signed l8editor Pro licenses …"): `POST /api/license` und Seite
  `/license` für den Datei-Download; Polar hinter `LicenseProvider`; Tests für
  gültig, unbekannt, erstattet, Anbieter nicht erreichbar und fehlende
  Konfiguration. Die App tauscht einen Kaufschlüssel ohne Punkt einmal online
  gegen die signierte Lizenz (`src-tauri/src/license/activation.rs`);
  Eigenbauten fragen nicht. Ein Rust-Test prüft eine von der Website signierte
  Lizenz. Lizenzen gelten jetzt auch für Builds vor dem Kaufdatum (D35).
  Offen: Ende-zu-Ende mit Polar-Testmodus; Polar-Antwortfelder und -Statuscodes
  sind aus der Dokumentation übernommen und ungeprüft. Bewusst nicht gelöst:
  Eine Erstattung nach der Aktivierung entzieht Pro nicht (Lizenz ist offline,
  D04), und ein Schlüssel kann beliebig oft getauscht werden (siehe
  Nutzer-Tabelle, „Missbrauchsschutz der Lizenzausstellung").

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
- Status: lokal erledigt 12.12.2026 durch Stream A in
  `~/Projekte/l8editor-website` (ohne Remote, kein Deploy). Schlankes Gerüst
  statt Kopie von l8db-website: Hero mit Editor-Screenshot, Funktionen, Preis
  (Vorschlag D06), Download je Plattform aus dem neuesten GitHub-Release
  (stündlich, sonst Releases-Seite), Rechtsseiten aus den B7-Entwürfen,
  `/license`. `next build`, Tests und Screenshots geprüft. Solange das
  Repository privat ist, zeigen alle Download-Links auf die Releases-Seite.

### B7 · Rechtstexte als Entwurf

- Pfade: `l8editor-website/app/(legal)/`, neu `docs/product/license-terms.md`.
- Impressum und Datenschutz an l8editor angepasst (App ohne Telemetrie;
  Netzwerkzugriffe: Updates, gewählter KI-Anbieter, Lizenzaktivierung).
  Lizenzbedingungen für Pro: Einzelperson, Geräte, Update-Zeitraum, Erstattung.
- Akzeptanz: Jeder Text trägt den Vermerk „Entwurf, nicht geprüft"; offene
  Angaben sind als Liste für den Nutzer aufgeführt.
- Status: Entwurf erledigt 12.12.2026 durch Stream A. `docs/product/imprint.md`,
  `privacy.md` und `license-terms.md` tragen den Vermerk und je eine Liste
  offener Angaben. Die Website-Seiten entstehen in B6 aus diesen Texten (D34).

### B8 · Lizenzen und Marke

- Pfade: `NOTICE`, `docs/third-party/`, neu `scripts/third-party-licenses.mjs`,
  neu `TRADEMARK.md`, `README.md`.
- Drittlizenzen für Frontend und Rust automatisch erzeugen (Muster:
  `~/Projekte/l8db/scripts/third-party-licenses.mjs`). Markenhinweis: Code frei
  nach Apache-2.0, Name und Logo nur für offizielle Builds.
- Akzeptanz: Skript läuft in CI und schlägt bei unbekannter oder
  Copyleft-Lizenz fehl.

Status: erledigt (Stream A hat den nicht committeten Stand aus Stream B übernommen, siehe „Reihenfolge“). `scripts/third-party-licenses.mjs` mit Regeln in `scripts/lib/third-party-license-policy.mjs` (Tests) erzeugt in `bun run build` den Bericht `src/generated/third-party-licenses.txt` (D30); die App zeigt ihn unter „Lizenzen und Quellen“ → „Bibliotheken“. `TRADEMARK.md`, Hinweise in `NOTICE` und `README.md`, MPL-Text unter `docs/third-party/licenses/`. Rechtliche Prüfung des Berichts steht in der Nutzer-Tabelle.

### B9 · Paketkanäle

- Pfade: neu `packaging/` (Homebrew, winget), neu
  `.github/workflows/release-followup.yml`.
- Aus `~/Projekte/l8db/packaging/` und `scripts/update-packaging.mjs`
  übernehmen. Einreichung bei den Kanälen bleibt Nutzer-Entscheidung.
- Akzeptanz: Manifeste werden aus einem Release erzeugt und validiert; kein
  automatischer Push in fremde Repositories.

### B10 · Erstabnahme vorbereiten

Status: Protokoll und Skript erledigt. `docs/product/acceptance.md` enthält elf Schritte mit erwartetem Ergebnis und Gate sowie je Plattform eine Ergebnistabelle. `scripts/acceptance-smoke.mjs` (Logik in `scripts/lib/acceptance-smoke.mjs`) prüft `--version` und `--mcp` (DA17) und läuft in `desktop-release.yml` gegen macOS-Bundle, Linux-Binärdatei und die installierte Windows-`.exe`, in `desktop-development.yml` ebenso. Die Abnahme selbst wartet auf signierte Builds (B5) und für die Schritte 9–11 auf B3 und B4.

- Pfade: `docs/desktop-releases.md`, neu `docs/product/acceptance.md`, neu
  `scripts/acceptance-smoke.mjs`, `scripts/lib/`.
- Ein Protokoll je Plattform (macOS ARM, macOS Intel, Windows) mit festen
  Schritten: Installation, Update von 1.4.1, Signaturprüfung, Projekt öffnen
  und exportieren, Agent mit Anthropic und mit Ollama oder LM Studio, MCP mit
  `l8editor --mcp` (unter Windows mit umgeleitetem stdio, offen aus A7),
  Lizenz eingeben, Testphase abgelaufen, Pro-Schranke.
- Das Skript prüft ohne Oberfläche, was sich automatisieren lässt: die
  installierte Binärdatei antwortet auf `--mcp` mit `initialize` oder dem
  Fehler −32002, und die Version stimmt mit dem Release überein.
- Abhängig von B3 und B5 für den vollständigen Lauf; Protokoll und Skript
  entstehen vorher.
- Akzeptanz: Das Skript läuft in `desktop-release.yml` gegen das gebaute
  Artefakt jeder Plattform. Jeder Punkt des Protokolls nennt erwartetes
  Ergebnis und das Gate, das er belegt.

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
| C2 | Bild vektorisieren | Glaxnimate „Trace Bitmap" | `layer.autoTrace` | Editor-Ablauf + Formebenen-Ausgabe und Vorschau in der Engine |
| C3 | Stabilisieren | Kdenlive, Shotcut | `warp.analyze`, `warp.status`, `warp.cancel` | Ablauf im Editor mit Fortschritt |
| C4 | Untertitel aus Sprache | Kdenlive, Shotcut | SRT-Import vorhanden (N06) | Transkription über A3 |
| C5 | Lautheit messen und angleichen | Kdenlive, Shotcut | nicht vorhanden | Messung nach ITU-R BS.1770 neu |
| C6 | Varianten aus CSV rendern | Remotion, Motion Canvas | Essential Graphics, Queue, Varianten (N01) | Ablauf im Editor, Pro |
| C7 | Schnittlisten-Austausch | OpenTimelineIO | `crates/interchange` | Import/Export-Dialog |
| C8 | Animiertes SVG exportieren | Friction, Glaxnimate | SVG nur Import | Export neu |
| C9 | Proxy-Medien | Kdenlive, Shotcut | `file.createProxy`, `file.setProxy`, `file.useProxy`, `file.setProxyNone` | Ablauf im Editor |
| C10 | Fehlende Medien neu verknüpfen | Kdenlive, Blender VSE | `footage.missing`, `footage.relink`, `file.relinkFootage` | Ablauf im Editor |
| C11 | Tempo, Standbild, Rückwärts | Shotcut, Blender VSE „Speed Control" | `layer.timeStretch`, `layer.freezeFrame`, `layer.timeReverse`, `layer.enableTimeRemap` | Ablauf im Editor |
| C12 | Audio zu Keyframes | Blender „Sound to Samples", Friction | `keys.audioToKeyframes` | Ablauf im Editor |
| C13 | Keyframes glätten und streuen | Blender F-Kurven-Modifier, Glaxnimate | `keys.smooth`, `keys.wiggle` | Ablauf im Editor |

Stand 11.12.2026: C1 ist gemergt (PR #10). C9–C13 wurden im Review ergänzt;
für alle fünf hat die Engine den Befehl, im React-Editor wird er nicht
aufgerufen (geprüft per Suche in `src/`). Schon vorhanden und deshalb kein
Paket: Audio-Blenden, Keyframe-Schleifen, Peak-Muster, Auslieferungsprofile,
Animationsvorgaben; Tracking ist im Viewer angebunden.

### C1 · Szenenerkennung

- Pfade: `src/editor/timeline/`, `src/editor/hooks/`.
- Auf einer Videoebene „Szenen erkennen": Vorschau der Schnittpunkte, dann
  Teilen in Ebenen oder Setzen von Markern. Die Analyse kann ohne Projektänderung
  laufen und vorgegebene Schnittpunkte beim Anwenden wiederverwenden.
- Akzeptanz: Ein Undo-Schritt; Abbruch ändert nichts; Test mit festem
  Engine-Ergebnis.

### C2 · Bild vektorisieren

- Status: erledigt 12.12.2026 durch Stream A (Übernahme des Stands aus Stream C, D32).
- Pfade: `src/editor/timeline/`, `src-tauri/engine/crates/engine/src/cmd/autotrace.rs`.
- Im Ebenenmenü auf einer Bild- oder Videoebene „Bild vektorisieren“ öffnen;
  Schwellwert, Toleranz und Umkehrung ändern die folgenlose Vorschau. Anwenden
  erstellt eine schwarze, bearbeitbare Formebene in einem Undo-Schritt.
- Akzeptanz: Parameterweitergabe, Fehlerfall, Vorschau ohne Historieneintrag,
  Formebenen-Ergebnis und Abbruch ohne Projektänderung sind getestet.

### C3 · Stabilisieren

- Pfade: `src/editor/effects/`, `src-tauri/src/tracking_requests.rs` (Abbruch
  wiederverwenden).
- Analyse mit Fortschritt und Abbruch, danach Stärke und Zuschnitt einstellbar.
- Akzeptanz: Abbruch beendet die Analyse; Fortschritt sichtbar; Ergebnis
  rücknehmbar.
- Status: erledigt 12.12.2026 durch Stream A (Übernahme nach Codex-Pause).
  Im Inspektor zeigt der Warp Stabilizer Analysestand, „Analysieren", Fortschritt
  mit „Abbrechen" und den Grund eines Fehlschlags; Stärke und Zuschnitt sind die
  Effektparameter (Stabilization, Borders). Das Ergebnis ist ein Undo-Schritt der
  Engine. `warp.status` meldet neu `outcome` (D33).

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
- Status: umgesetzt 12.12.2026 durch Stream A (Übernahme nach Codex-Pause,
  D36). Befehlspalette/Menü Komposition → „Varianten aus CSV …“. Engine
  `variants.plan` prüft Spalten, IDs, Zielpfade, Werte und Textüberlauf;
  `variants.queue` legt je Zeile eine Komposition im Ordner „Varianten“ mit
  einer Instanz der Vorlage und einen Renderauftrag an, ein Undo-Schritt.
  Pro-Schranke im Tauri-Befehl `variants_queue`; `l8engine_call` lehnt
  `variants.queue` auch in Batch- und Skriptschritten ab. Offen: Screenshot der laufenden App (Systemdialoge
  von macOS lagen über dem Fenster).

### C7 · Schnittlisten-Austausch

- Pfade: `src/editor/project/`, `src/editor/export/ProjectExportDialog.tsx`.
- OTIO, FCPXML und EDL im Import- und Exportdialog anbieten; Bericht über
  nicht übertragene Ebenen.
- Akzeptanz: Rundlauf einer Beispielsequenz mit Schnitt, Blende und Marker.
- Ist (12.12.2026, Stream A): Datei ▸ „Schnittliste importieren …“ und
  „Schnittliste exportieren …“ öffnen `TimelineInterchangeDialog`
  (`src/editor/interchange/`) über `file.importTimeline` und
  `file.exportTimeline`; Formate XML, FCPXML, OTIO, EDL, AAF, OMF. Der Bericht
  nennt fehlende Medien und nicht übernommene bzw. nicht übertragene Ebenen.
  Rundlauftest `round_trip_keeps_cut_dissolve_and_marker` in
  `crates/interchange` für XML, FCPXML und OTIO (D37).

### C8 · Animiertes SVG

- Pfade: `src-tauri/engine/crates/svg/`, `src/editor/export/`.
- Formebenen mit Transform- und Pfad-Keyframes als SVG mit SMIL ausgeben;
  Warnliste für nicht unterstützte Merkmale wie beim Lottie-Export.
- Akzeptanz: Referenzdateien rendern im Browser bildgleich zu drei
  Prüfzeitpunkten.

### C9 · Proxy-Medien

- Pfade: `src/editor/project/` (neu `proxy/` mit `hooks/`, `types/`),
  `src/editor/project/ProjectItemEntry.tsx`.
- Am Medieneintrag „Proxy erstellen" mit Fortschritt, danach Umschalter
  Original/Proxy je Eintrag und Kennzeichen am Eintrag. Der Export nutzt immer
  das Original; die Oberfläche sagt das einmal.
- Vor Beginn Parameter mit `describe_command` für die vier Befehle prüfen.
- Akzeptanz: Tests für Erstellen, Umschalten, Entfernen und den Fehlerfall
  (Zielordner nicht schreibbar). Screenshots geprüft.
- Ist (12.12.2026, Stream A): Menü „Proxy“ in der Vorschau des gewählten
  Projekteintrags (`src/editor/project/proxy/`): „Proxy erstellen“ für
  Kompositionen (Renderliste, Fortschritt am Eintrag, Fehler mit Meldung),
  „Proxy-Datei wählen …“ für Video und Bilder, Umschalter Original/Proxy,
  Entfernen; Kennzeichen „P“ am Eintrag. `project.summary` meldet
  `proxy: {enabled}`. Export bleibt beim Original (D39). Offen: Screenshot;
  Footage-Proxy per Transcode als eigenes Paket C9b.
- C9b (offen): Proxy für Footage per Transcode in der Engine (Hintergrundjob,
  halbe Auflösung, ProRes), danach „Proxy erstellen“ auch für Medien.

### C10 · Fehlende Medien neu verknüpfen

- Pfade: `src/editor/project/ProjectOpenNotice.tsx`, neu
  `src/editor/project/relink/`.
- Nach dem Öffnen listet der vorhandene Hinweis fehlende Medien aus
  `footage.missing`. „Ordner wählen" sucht dort nach gleichen Dateinamen und
  zeigt die Zuordnung zur Bestätigung; einzelne Einträge lassen sich von Hand
  wählen.
- Akzeptanz: Ein Undo-Schritt für alle Zuordnungen; Test mit drei fehlenden
  Dateien, von denen zwei gefunden werden; nicht gefundene bleiben gelistet.
- Ist (12.12.2026, Stream A): Der Öffnungshinweis listet `footage.missing`;
  „Ordner wählen“ sucht per `file.relinkFootage` (Trockenlauf) und zeigt die
  Zuordnung, einzelne Einträge per Dateiauswahl. „Verknüpfen“ schickt alle
  Zuordnungen als `engine.batch` mit `footage.relink` (ein Undo-Schritt, D38).
  Die drei Befehle sind aus der Befehlspalette ausgeblendet.

### C11 · Tempo, Standbild, Rückwärts

- Pfade: `src/editor/timeline/TimelineClipSettings.tsx`,
  `src/editor/timeline/hooks/`.
- In den vorhandenen Clip-Einstellungen: Tempo in Prozent mit neuer Dauer als
  Vorschau, „Rückwärts", „Standbild an der Zeitmarke". Kein zweiter Ort für
  dieselben Werte.
- Akzeptanz: Tests für Parameterweitergabe und für abgelehnte Werte (0 %,
  Ebene ohne Quelle). Jede Aktion ist ein Undo-Schritt.
- Ist (12.12.2026, Stream A übernimmt von Codex): eigene Gruppe in den
  Clip-Einstellungen der Spur-Timeline (`TimelineClipTime.tsx`,
  `hooks/use-clip-time.ts`, `lib/clip-tempo.ts`): Tempo in Prozent mit neuer
  Dauer als Vorschau (Enter oder Verlassen übernimmt, Richtung bleibt),
  Schalter „Rückwärts“ und „Standbild an der Zeitmarke“ (nur Footage und
  Komposition). Je ein Engine-Befehl, also ein Undo-Schritt (D40).
  Screenshot offen: macOS-Systemdialoge lagen über allen Fenstern.

### C12 · Audio zu Keyframes

- Pfade: `src/editor/animation/` (neben `peak/`), `src/editor/hooks/`.
- Aus dem Ton der Komposition eine Null-Ebene mit Amplituden-Keyframes
  erzeugen und eine gewählte Eigenschaft per Ausdruck daran binden (Stärke
  einstellbar). Ergänzt das Peak-Muster, ersetzt es nicht.
- Akzeptanz: Test mit festem Engine-Ergebnis; ohne Tonspur erklärt die
  Oberfläche, was fehlt; ein Undo-Schritt.

### C13 · Keyframes glätten und streuen

- Pfade: `src/editor/keyframes/` (neu `assist/` nach dem Muster von `loop/`).
- Für ausgewählte Keyframes „Glätten" (Toleranz) und „Streuen" (Frequenz,
  Stärke) mit Vorschau der Kurve vor dem Anwenden.
- Akzeptanz: Tests für Parameterweitergabe, leere Auswahl und Abbruch ohne
  Änderung; ein Undo-Schritt.

Bekannter Engine-Fehler (12.12.2026, nicht Teil von C3): Die Warp-Analyse
auf der Precomp-Ebene „Lower Third" im Demo-Projekt scheitert mit „no frame at
9.009 s", weil das Ebenenende jenseits der Precomp-Dauer liegt. Die Analyse muss
auf die Dauer der Quelle begrenzt werden.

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

Stand 11.12.2026, 22:55. Engpass ist Workstream B: Von zehn Paketen ist eines
gemergt, und sechs der neun Gates hängen an B. Workstream A hat seine Gates im
Code erfüllt und gibt deshalb Kapazität an B ab.

1. Stream B: B8 → B3 → B5 → B4 → B6 → B7 → B9. B3 vor allem anderen nach B8,
   weil ohne Pro-Schranke nichts verkauft wird und B4, B10 und C6 darauf
   aufbauen.
2. Stream A: A10 abschließen, dann B1 (CSP; kennt die Anbieterschicht) und
   B10 (enthält die offenen Prüfungen aus A7), danach A11 → A12 → A13 → A14.
   A11–A14 sind kein Gate und warten, solange ein B-Paket von A offen ist.
3. Stream C: C2 → C3 (damit ist das Gate erfüllt) → C6 (die Stapelausgabe ist
   Teil des Pro-Versprechens aus D03 und steht auf der Landingpage) → C7 → C10
   → C9 → C11 → C4 → C13 → C12 → C5 → C8.
4. B1 und B3 berühren beide `src-tauri/src/lib.rs` bzw. `agent_tools.rs` und
   `mcp/endpoint.rs`: B1 zuerst mergen, B3 darauf rebasen.
5. B4–B7 werden lokal bis zum Testlauf fertig; online gehen sie erst nach den
   Nutzer-Entscheidungen. Release 1.5.0 nach `main` gibt nur der Nutzer frei.
6. Übernahme 12.12.2026 (Fable): Codex (Stream B und C) ist bis 31.12.2026
   18:57 gesperrt. Stream A übernimmt nach A12 in dieser Reihenfolge: B8 (Stand
   aus Stream B), B3, C2 (Stand aus Stream C), C3, B7 als Entwurf, B4 und B6
   nur lokal, danach A13 und A14. B5 und B9 warten auf Secrets des Nutzers, C6
   wartet auf Codex.
