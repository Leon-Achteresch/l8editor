# Entscheidungslog

Neue Einträge unten anhängen, bestehende nicht umschreiben. Eine Entscheidung
wird durch einen neuen Eintrag ersetzt, der die alte Nummer nennt.
Umsetzung und Pakete: [roadmap.md](roadmap.md).

Format: Datum · Entscheidung · Grund · Verworfen. Einträge aus Workstream A tragen die
Kennung `DAnn`, damit parallel arbeitende Streams keine Nummer doppelt vergeben.

## Geschäftsmodell und Go-live

**D01 · 2026-12-11 · Verkauft wird „l8editor Pro" als einmalige Lizenz für die offiziellen Builds.**
Grund: Passt zu Apache-2.0, braucht kein Konto und nimmt bestehenden Nutzern nichts weg.
Verworfen: Bezahlte Downloads der signierten Builds; die Updates laufen offen über GitHub Releases und wären nicht zu schützen.

**D02 · 2026-12-11 · Der gesamte Code bleibt Apache-2.0 in diesem Repository; ein Eigenbau ohne Lizenzschlüssel hat alle Funktionen.**
Grund: Ein geschlossenes Pro-Modul würde zwei Codebasen und Misstrauen erzeugen; bezahlt wird für fertige Builds, Updates und Support.
Verworfen: Open Core mit geschlossenem Zusatzmodul.

**D03 · 2026-12-11 · Pro schaltet „KI & Automatisierung" frei: In-App-Agent, schreibender MCP-Zugriff, Stapelausgabe. Bearbeitung, Export und lesender MCP-Zugriff bleiben frei.**
Grund: Der Kaufgrund ist gesparte Zeit; ein beschränkter Export würde die freie Version entwerten und Erstnutzer vertreiben.
Verworfen: Exportgrenzen oder Wasserzeichen in der freien Version.

**D04 · 2026-12-11 · Lizenz ist ein Ed25519-signiertes JSON, einmal online ausgestellt, danach offline geprüft; gültig für alle Builds bis `updatesUntil`.**
Grund: Funktioniert ohne Netz und ohne eigenes Backend mit Zustand; ältere Builds bleiben dauerhaft nutzbar.
Verworfen: Online-Prüfung bei jedem Start; Abo.

**D05 · 2026-12-11 · Lizenzausstellung über eine zustandslose Funktion der Website, der Zahlungsanbieter bleibt austauschbar.**
Grund: Die App kennt nur das eigene signierte Format; ein Anbieterwechsel ändert keinen App-Code.
Verworfen: Lizenz-API des Anbieters direkt aus der App.

**D06 · 2026-12-11 · Vorschlag Zahlungsanbieter: Polar als Merchant of Record; Preis 49 € zum Start, 12 Monate Updates, 14 Tage Testphase. Entscheidung liegt beim Nutzer.**
Grund: Ein Merchant of Record übernimmt die EU-Umsatzsteuer; ein Einmalpreis passt zu einem Werkzeug ohne laufende Serverkosten.
Verworfen: Stripe direkt; die Umsatzsteuer je Land läge dann beim Nutzer.

**D07 · 2026-12-11 · Signatur über die vorhandene Apple Developer ID aus l8db; Windows-Authenticode wird im Workflow vorbereitet und greift, sobald Secrets gesetzt sind.**
Grund: Keine neuen Kosten für macOS; unsignierte Windows-Installer mit SmartScreen-Warnung sind für ein Kaufprodukt nicht tragbar.
Verworfen: Go-live mit unsignierten Windows-Builds.

**D08 · 2026-12-11 · Der bestehende Release-Ablauf bleibt; kein release-please.** Ersetzt durch D55.
Grund: Versionsvergabe, Signaturprüfung und Freigabe sind in `desktop-release.yml` bereits abgenommen; ein Umbau bringt vor dem Verkauf nur Risiko.
Verworfen: Übernahme von `release-please-config.json` aus OpenExecutive.

**D09 · 2026-12-11 · Name und Logo „l8editor" sind offiziellen Builds vorbehalten (`TRADEMARK.md`).**
Grund: Apache-2.0 gibt keine Markenrechte; so bleibt ein umbenannter Fork erlaubt, ein gleichnamiger Nachbau nicht.
Verworfen: Kein Markenhinweis.

## KI und MCP

**D10 · 2026-12-11 · Agentenschleife und alle Anbieteraufrufe laufen in Rust; der WebView erhält nie einen Schlüssel.**
Grund: Schlüssel im LocalStorage sind für jedes Skript im WebView lesbar, und die CSP kann danach geschlossen werden.
Verworfen: Schleife im Frontend mit Schlüssel aus dem Schlüsselbund.

**D11 · 2026-12-11 · API-Schlüssel und Lizenz liegen im OS-Schlüsselbund über das vorhandene `keyring`-Crate; der bisherige LocalStorage-Schlüssel wird einmal migriert und gelöscht.**
Grund: Abhängigkeit und Muster sind mit `canva/store.rs` schon im Projekt.
Verworfen: Verschlüsselte Datei im App-Ordner; `tauri-plugin-stronghold`.

**D12 · 2026-12-11 · Zwei Anbieteradapter: Anthropic Messages API und OpenAI-kompatibles `/chat/completions` für Ollama, LM Studio und eigene Endpunkte.**
Grund: Deckt Cloud und lokal mit zwei Protokollen ab; weitere Anbieter sind über den kompatiblen Endpunkt erreichbar.
Verworfen: Eigener Adapter je Anbieter.

**D13 · 2026-12-11 · Agent und MCP nutzen denselben Weg: `tools::run` im Engine-Thread der Tauri-App, gegen die laufende Sitzung.**
Grund: Eine Stelle für Freigabestufen, Confinement und Lizenzschranke; Änderungen erscheinen sofort im Editor und im Undo-Verlauf.
Verworfen: Zweite headless-Sitzung neben dem Editor; sie würde auf derselben Projektdatei konkurrieren.

**D14 · 2026-12-11 · MCP-Clients verbinden sich über stdio mit `l8editor --mcp`; dieselbe Binärdatei leitet an einen Loopback-Endpunkt der laufenden App weiter.**
Grund: stdio funktioniert in Claude Desktop, Claude Code und Cursor ohne Zusatzwerkzeug, und es muss keine zweite Binärdatei signiert und ausgeliefert werden.
Verworfen: Streamable HTTP auf localhost; braucht einen HTTP-Server mit Origin-Prüfung und ist in Claude Desktop lokal nicht direkt eintragbar.

**D15 · 2026-12-11 · Der Loopback-Endpunkt ist standardmäßig aus, nutzt einen Zufallsport und ein 256-Bit-Token aus einer nur für den Nutzer lesbaren Datei; das Token wechselt bei jedem Einschalten.**
Grund: Andere lokale Prozesse und Webseiten dürfen den Editor nicht steuern können.
Verworfen: Der Steuerkanal der egui-App (`--control`); er hat keine Authentifizierung.

**D16 · 2026-12-11 · Drei Werkzeugstufen: `read` frei, `edit` rücknehmbar ohne Rückfrage, `confirm` mit Dialog in der App. `control`, `script_ui` und `ui_*` sind gesperrt.**
Grund: Eine Rückfrage bei jeder Änderung macht den Agenten unbrauchbar; nicht rücknehmbare Aktionen (Sitzung ersetzen, Dateien schreiben, Skripte) brauchen eine Zustimmung.
Verworfen: Bestätigung für jeden Aufruf; gar keine Bestätigung.

**D17 · 2026-12-11 · Confinement ist in der App immer aktiv: Lesen im Projekt- und Medienordner, Schreiben im Projekt- und Exportordner.**
Grund: Ein Modell darf über Befehlsparameter keine beliebigen Dateien lesen oder überschreiben.
Verworfen: Confinement als abschaltbare Option.

**D18 · 2026-12-11 · Es bleibt bei einem Chat-Panel; der Issue-Entwurf wird ein Werkzeug des Agenten.**
Grund: `AGENTS.md` verlangt jede Funktion genau einmal in der Oberfläche.
Verworfen: Zweites Panel für den Agenten neben dem Issue-Chat.

**D19 · 2026-12-11 · Agentenqualität wird mit festen Aufgaben am Projektstand gemessen, in CI gegen aufgezeichnete Antworten.**
Grund: Prüfungen am Wortlaut sind instabil, und Läufe gegen echte Modelle kosten Geld.
Verworfen: Evals gegen echte Modelle in CI.

**DA01 · 2026-12-11 · Das Confinement gilt nur für den einzelnen Werkzeugaufruf; die Wurzeln werden bei jedem Aufruf aus der Sitzung abgeleitet: Lesen im Projektordner und in den Ordnern importierter Medien, Schreiben im Projektordner und in der Voreinstellung „Standard-Ausgabeordner".**
Grund: Der Editor selbst bleibt unbeschränkt, und die Wurzeln folgen dem gerade offenen Projekt ohne eigenen Zustand. Ein ungespeichertes Projekt darf nichts schreiben. Seit 2026-12-23 lehnt während des Aufrufs auch die Dateischnittstelle der Sitzung jedes Schreiben außerhalb der Schreibwurzeln ab, damit ein nicht eingestufter Befehl nicht daran vorbeikommt.
Verworfen: `Backend::confine` für die ganze Sitzung; es würde auch die Importe und Medien des Nutzers einschränken.

**DA02 · 2026-12-11 · Zur Stufe `confirm` gehören neben `open_project`, `save_project`, `run_script`, `file.*` und `renderQueue.render` alle Befehle, die laut Confinement Dateien schreiben oder Skripte ausführen, sowie `render_frame` mit `path`; Befehle in `engine.batch` werden mitgeprüft.**
Grund: „Schreibt Dateien" soll vollständig erfasst sein, nicht nur über Namenspräfixe. Lesewerkzeuge, die über einen Parameter etwas ändern, zählen mit diesem Parameter nicht als Lesen: `history` mit `goto` ist `edit`, `render_preview` mit `path` ist `confirm`.
Verworfen: Nur die Liste aus der Roadmap.

**DA03 · 2026-12-11 · A2 bringt einen schlanken Rust-Aufruf der Anthropic Messages API (`ai_anthropic_message`) mit; A3 baut ihn zur Anbieterschicht aus.**
Grund: Ohne ihn wäre der Issue-Chat zwischen A2 und A3 ohne Schlüssel und damit kaputt; der WebView sieht den Schlüssel schon ab A2 nicht mehr.
Verworfen: Einen Lese-Befehl für den Schlüssel bis A3 behalten; A2 und A3 in einem PR.

**DA04 · 2026-12-11 · Schlüssel liegen im Dienst `com.leon.l8editor.ai`, ein Konto je Anbieter aus einer festen Liste (zunächst `anthropic`; A3 ergänzt `custom`); lokale Profile brauchen keinen. Schlüssel haben 12–512 druckbare ASCII-Zeichen, laufende Anfragen sind über `ai_cancel` abbrechbar.**
Grund: Eine feste Liste verhindert beliebige Einträge aus dem WebView; die Mindestlänge verhindert, dass die angezeigten letzten vier Zeichen den ganzen Schlüssel verraten.
Verworfen: Ein Konto pro Profil-ID.

**DA05 · 2026-12-11 · Das interne Nachrichtenformat ist das Blockformat der Anthropic Messages API (`text`, `tool_use`, `tool_result`); der OpenAI-kompatible Adapter übersetzt. Ein eigener Endpunkt wird mit Adresse und optionalem Schlüssel als ein Eintrag im Schlüsselbund gespeichert.**
Grund: Der Issue-Chat und A4 sprechen schon dieses Format; weil Adresse und Schlüssel nur zusammen geändert werden, kann der WebView einen gespeicherten Schlüssel nicht an eine andere Adresse umleiten.
Verworfen: Eigenes neutrales Format; Adresse des eigenen Endpunkts als Parameter jedes Aufrufs.

**DA06 · 2026-12-11 · Alle Änderungen einer Agenten-Antwort werden zu einem Undo-Schritt „AI Agent" gefaltet, auch bei Abbruch; eine Antwort endet bei Text, bei `draft_issue` oder nach 24 Modellaufrufen. Werkzeugaufrufe, die das Modell danach noch verlangt, kommen als `pendingResults` an das Frontend, das sie der nächsten Nutzernachricht voranstellt.**
Grund: Wie `engine.batch` bleibt der Verlauf lesbar und ein Klick nimmt die ganze Antwort zurück; die Anthropic- und OpenAI-Formate verlangen, dass jeder Werkzeugaufruf in der nächsten Nachricht beantwortet wird. Änderungen, die der Nutzer während einer laufenden Antwort selbst macht, landen im selben Schritt.
Verworfen: Ein Undo-Schritt je Werkzeugaufruf; Fortsetzen der Schleife nach einem Entwurf ohne Nutzerantwort.

**DA07 · 2026-12-11 · Rückfragen der Stufe `confirm` laufen über ein gemeinsames Register (`src-tauri/src/confirm.rs`, Ereignis `ai:confirm`, Antwort `ai_confirm`), das A6 mitbenutzt; ohne Antwort nach 60 s gilt die Rückfrage als abgelehnt. Bis A5 lehnt das Frontend jede Rückfrage sofort ab.**
Grund: Agent und MCP-Endpunkt brauchen denselben Dialog; eine sofortige Ablehnung ist sicherer als Werkzeuge ohne Bestätigung.
Verworfen: Getrennte Register für Agent und MCP.

**DA08 · 2026-12-11 · „Rückgängig" je Antwort (`ai_undo_answer`) nimmt eine Antwort nur zurück, solange ihr Undo-Schritt oben auf dem Verlaufsstapel liegt; sonst meldet die App, dass danach weitere Änderungen folgten. Die Profilwahl sitzt in der Kopfleiste des KI-Chats; lokale Profile nehmen das erste Modell, das der Server meldet. Der eigene Endpunkt erscheint erst, wenn er eingerichtet ist.**
Grund: Ein Undo unter späteren Änderungen würde fremde Schritte mitnehmen; die Wahl gehört dorthin, wo sie wirkt, und braucht keine eigene Einstellungsseite.
Verworfen: Wiederherstellen eines alten Projektstands über spätere Änderungen hinweg; Profilwahl unter Einstellungen.

**DA09 · 2026-12-11 · Der Engine-Thread besitzt einen `McpServer`; über den Endpunkt laufen `initialize`, `tools/list` und Ressourcen durch `McpServer::handle`, `tools/call` dagegen durch Stufe, Rückfrage und `run_confined` wie im Agenten. Die Endpunktdatei heißt `mcp-endpoint.json` (`port`, `token`), Einstellungen stehen in `mcp.json` (`enabled`, `mode`), beides im Konfigurationsordner der App-Kennung (Release und Development getrennt). Eingeschaltet gilt der Modus „Bearbeiten"; ein Moduswechsel gilt sofort für Aufrufe, ohne neues Token, und wird nach einer Rückfrage erneut geprüft. Eine MCP-Rückfrage holt das Hauptfenster nach vorn und nennt im Dialog den MCP-Client als Herkunft; eine abgelaufene Rückfrage meldet die App beim Bestätigen.**
Grund: Ein Werkzeugpfad für Agent und MCP hält Stufen und Confinement gleich; der Stdio-Zugang aus A7 findet die Datei ohne Tauri. Unter Windows schützt der Benutzerordner `%APPDATA%` die Dateien bereits auf den aktuellen Nutzer.
Verworfen: Ein eigenes MCP-Protokoll neben `McpServer`; neues Token bei jedem Moduswechsel; „Nur lesen" als Voreinstellung.

**DA10 · 2026-12-11 · `l8editor --mcp` leitet Zeilen ohne Tokio und ohne Fenster an den Endpunkt aus A6 weiter; den Konfigurationsordner bestimmt die App-Kennung aus dem einmal erzeugten Tauri-Kontext. Ohne Endpunktdatei, bei abgelehnter Verbindung oder wenn die App die Verbindung schließt, bekommt jede offene und jede weitere Anfrage den MCP-Fehler −32002 „l8editor MCP ist deaktiviert. In l8editor unter Einstellungen aktivieren."; der Zugang bleibt bis zum Ende von stdin offen.**
Grund: Clients sehen sofort einen verständlichen Fehler statt hängender Anfragen; Release und Development finden jeweils ihren eigenen Endpunkt.
Verworfen: Automatischer Neuaufbau der Verbindung nach dem Einschalten; Starten der App aus dem Zugang heraus.

**DA11 · 2026-12-11 · Der Ein-Klick-Eintrag schreibt in Claude Desktop, Claude Code (`~/.claude.json`) und Cursor nur den Schlüssel `mcpServers.l8editor` (`command` = App-Binärdatei, unter Linux die AppImage-Datei, `args` = `["--mcp"]`). Die Datei wird mit Reihenfolge der Schlüssel gelesen und geschrieben (`serde_json` mit `preserve_order`), vorher als `.l8editor.bak` gesichert, atomar ersetzt, mit unveränderten Dateirechten und über Symlinks hinweg; ändert ein Client die Datei währenddessen, wird neu gelesen statt überschrieben. Läuft die App aus einem temporären macOS-Ordner (App Translocation), wird nichts eingetragen. Ist die Datei kein gültiges JSON-Objekt oder `mcpServers` kein Objekt, bricht der Eintrag mit Fehler ab und ändert nichts. Das Protokoll zeigt die letzten 200 Aufrufe aus höchstens den letzten 256 KiB der Datei und lädt alle vier Sekunden nach.**
Grund: Fremde Einträge und Einstellungen der Clients bleiben Byte für Byte erhalten; ein Fehler im Client-Format darf nie Nutzerdaten überschreiben.
Verworfen: `claude mcp add` aufrufen (setzt installierte CLI voraus, deckt Claude Desktop und Cursor nicht ab); weitere Clients wie in l8db (nicht in A8 gefordert).

**DA12 · 2026-12-11 · Agenten-Evals sind JSON-Dateien je Aufgabe (`setup`, `recording`, `checks` mit JSON-Pointer und `equals`/`length`) und laufen als Rust-Test durch dieselbe Schleife `run_turn` und dieselben `EngineTools` wie die App, gegen eine frische Engine je Aufgabe. Rückfragen der Stufe `confirm` werden abgelehnt. Ein Test stellt sicher, dass jede Aufgabe ohne Änderung durch den Agenten scheitert. CI führt nur die Aufnahmen aus (eigener Job auf Ubuntu); der Lauf gegen echte Modelle ist ein ignorierter Test mit `L8_EVAL_PROFILE`/`L8_EVAL_MODEL`, der Mitschnitte als neue Aufnahmen schreibt.**
Grund: Geprüft wird der Projektstand statt des Wortlauts; Aufnahmen machen CI ohne Netz und ohne Kosten reproduzierbar. Werte, die die Lesewerkzeuge nicht liefern (z. B. Farbe einer Farbfläche), werden nicht geprüft.
Verworfen: Bewertung durch ein zweites Modell; Evals im Frontend mit gemockter Engine.

**DA13 · 2026-12-11 · Die Modellwahl sitzt neben der Profilwahl in der Kopfleiste des KI-Chats und wird je Profil gespeichert; „Eigener Endpunkt" steht immer in der Profilwahl und wird im Chat-Panel an der Stelle des Schlüsselformulars eingerichtet. Das ersetzt aus DA08 „lokale Profile nehmen das erste Modell" und „erscheint erst, wenn er eingerichtet ist".**
Grund: Schlüssel und Profil werden schon im Chat-Panel eingerichtet; jede Funktion bleibt genau einmal in der Oberfläche.
Verworfen: Eigene Seite Einstellungen → KI; sie würde Profil und Schlüssel doppelt anbieten.

**DA14 · 2026-12-11 · `tool_result` trägt ein optionales PNG; nur der Anthropic-Adapter übermittelt es, der OpenAI-kompatible Adapter sendet die Bildinfo als Text. Je Anfrage gehen höchstens zwei Bilder mit längster Seite 768 an das Modell.**
Grund: Lokale Modelle ohne Bildeingabe brechen bei Bildteilen mit einem Fehler ab, und die Fähigkeit ist über `/models` nicht zuverlässig abfragbar; die Grenze hält Kosten und Kontext klein.
Verworfen: `image_url` für alle Profile; Schalter „Bilder senden" je Profil.

**DA15 · 2026-12-11 · Der Agent bekommt Auswahl, aktive Komposition und Zeitmarke bei jedem Modellaufruf als Abschnitt im Systemprompt, gelesen über `get_state` im Engine-Thread; `get_state` wird kein Werkzeug des Modells.**
Grund: „Diese Ebene" funktioniert ohne zusätzlichen Werkzeugschritt, und der Stand ist auch nach eigenen Änderungen aktuell.
Verworfen: `get_state` als Werkzeug im Satz; Kontext aus dem Frontend mitschicken.

**DA16 · 2026-12-11 · Die CSP erlaubt für `connect-src` nur `ipc:` und `http://ipc.localhost`; der Update-Endpunkt fehlt, Stile dürfen inline sein, Skripte nicht. Zod läuft ohne JIT.**
Grund: Der Updater prüft in Rust, die WebView ruft den Endpunkt nie auf. Windows und Linux sprechen IPC über `http://ipc.localhost`. Motion, Radix und `chart.tsx` setzen Inline-Stile; Tauri ergänzt in `style-src` keine Nonces (`dangerousDisableAssetCspModification`), sonst würde `'unsafe-inline'` ignoriert. Zods Probe mit `Function("")` löst sonst einen CSP-Verstoß aus. Canva-Exporte lädt Rust (`canva_save_export`, nur `https://*.canva.com`); `img-src` erlaubt `https://*.canva.com` für die Vorschaubilder im Canva-Browser.
Verworfen: Update-Endpunkt oder Canva-Hosts in `connect-src`; Nonces für Stile.

**DA17 · 2026-12-12 · Die Binärdatei meldet ihre Version mit `--version`; der Smoke-Test der Erstabnahme prüft `--version` und `--mcp` und läuft in beiden Desktop-Workflows.**
Grund: Ohne laufende App antwortet `--mcp` nur mit −32002, und `serverInfo` nennt die Engine-Version, nicht die App-Version. `--version` endet wie `--mcp` vor dem Start von Tauri und funktioniert damit ohne Oberfläche auf jeder Plattform. Unter Windows ruft `test-windows-installer.ps1` das Skript gegen die installierte `.exe` auf; das prüft `--mcp` mit umgeleitetem stdio ohne Konsole (offen aus A7). Der Development-Workflow führt es ebenfalls aus, damit Fehler vor dem ersten Release auffallen.
Verworfen: Version im Fehler −32002 mitsenden; Version aus `Info.plist` bzw. den Dateieigenschaften der `.exe` lesen.

**DA18 · 2026-12-12 · Die Kopfleiste des KI-Chats zeigt Anbieter- und Modellwahl statt des Titels „KI-Chat“; der Titel bleibt für Screenreader.**
Grund: Bei 375 px Panelbreite passen Titel, zwei Auswahlfelder und drei Icon-Buttons nicht in eine Zeile, und der Titel wiederholt den Schalter der Hauptleiste. Lange Modellnamen werden gekürzt, die Liste zeigt sie vollständig.
Verworfen: zweite Kopfzeile für die Modellwahl; Modellwahl im Eingabefeld.

**DA19 · 2026-12-22 · Zwei Profile ohne API-Schlüssel: „ChatGPT (über Codex)“ und „Claude (über Claude Code)“. l8editor startet je Antwort die installierte, vom Nutzer selbst angemeldete CLI nicht interaktiv (`codex exec --json`, `claude --print`) und liest deren Ereignisse. Die CLI bekommt nur die Werkzeuge des Agenten über einen eigenen lokalen Zugang mit Einmal-Token; jeder Aufruf läuft durch `EngineTools` und damit durch dieselben Stufen, dieselbe Rückfrage und dasselbe Confinement (D13, D16, D17).**
Grund: Nutzer haben ein ChatGPT- oder Claude-Konto, aber keinen API-Schlüssel. Shell, Dateizugriff, Websuche, Subagenten, Hooks, Plugins und eigene MCP-Server der CLI sind abgeschaltet; Codex läuft zusätzlich in der Nur-Lesen-Sandbox ohne Freigaben. Kennt eine CLI-Version einen dieser Schalter nicht, bricht sie ab, statt offen zu laufen. Konten und Einstellungen der CLIs bleiben unberührt, Sitzungen werden nicht gespeichert; l8editor schickt den gekürzten Verlauf mit.
Bedingung: Anthropic erlaubt das Starten von Claude Code aus einem Produkt nur mit unveränderter Binärdatei, eigener Anmeldung jedes Nutzers und Zustimmung zu den Commercial Terms (code.claude.com/docs/en/legal-and-compliance, Stand 22.12.2026). Die App bietet deshalb keine Anmeldung an und liest keine Zugangsdaten; sie nennt nur den Befehl. Die Zustimmung klärt der Anbieter der App vor einem Release.
Verworfen: `codex app-server` (als experimentell gekennzeichnet, lädt die MCP-Server aus der Nutzerkonfiguration mit); Mitlaufen über den MCP-Schalter der Einstellungen (der gilt für fremde Programme und ist standardmäßig aus); Anmeldung in der App.

**DA20 · 2026-12-22 · Eine Antwort ist ein Protokoll (`TurnLog`), das Text, Werkzeugaufrufe und Ergebnisse sofort an den Chat sendet. Abbruch und Fehler behalten, was bis dahin fertig ist, und auch diese Teilantwort ist als Ganzes rücknehmbar.**
Grund: Bisher zeigte der Chat bis zum Ende nur „Denkt nach …“, und bei einem Fehler im fünften Schritt blieben die Änderungen ohne sichtbaren Verlauf und ohne „Rückgängig“ im Projekt. Offene Aufrufe bekommen beim Abbruch ein Fehlerergebnis, damit der Verlauf für jeden Anbieter gültig bleibt. „Gestoppt“ und „Zurückgenommen“ stehen als Notiz im Verlauf (`lib/chat-notes.ts`): Der Chat zeigt sie auch nach einem Neustart, und das Modell führt eine gestoppte Bitte nicht mit der nächsten Nachricht aus. Text und Werkzeugaufrufe einer CLI kommen über zwei Wege (Ausgabe und lokaler Zugang); ein Aufruf läuft deshalb erst, wenn die CLI ihn in ihrer Ausgabe angekündigt hat, spätestens nach einer Sekunde. So bleibt die Reihenfolge erhalten und kein Satz wird zerschnitten.
Verworfen: Teilantworten verwerfen; Rückgängig automatisch beim Abbruch (nimmt gewollte Schritte mit).

**DA21 · 2026-12-22 · Erweiterungspunkte des Chats: Werkzeuge der Engine, Karten und Bilder.**
- Werkzeug der Engine: Name in `ENGINE_TOOLS` (`src-tauri/src/ai/chat_tools.rs`) und deutsche Bezeichnung in `lib/tool-labels.ts`. Stufe und Confinement kommen aus `agent_tools.rs`. Neue Befehle der Engine brauchen nichts davon, sie laufen über `command_run`; ein wiederkehrender Ablauf bekommt eine Zeile in `recipes.rs`.
- Nachschlagewerk ohne Engine: Werkzeug und Antwort in einem eigenen Modul, angeboten in `chat_tools()` und beantwortet am Anfang von `call()` in `agent.rs`. So arbeitet `explain_term` (`glossary.rs`, DG01), ohne auf die Engine zu warten oder das Projekt zu ändern.
- Karte: ein Werkzeug, das die Antwort beendet und auf den Nutzer wartet, etwa der Issue-Entwurf. Name in `CARD_TOOLS` samt Schema in `chat_tools.rs`, Komponente mit `AiCardProps` in `lib/chat-cards.ts`. Die Karte ruft `onAnswer(text)`; der Text geht als Werkzeugergebnis ans Modell, das danach weitermacht. Je Antwort geht eine Karte; weitere bekommen ein Fehlerergebnis und kommen in der nächsten Antwort. So lassen sich ein Feedback-Entwurf oder geführte Schritte, die Elemente der Oberfläche markieren, ohne Änderung an der Schleife ergänzen.
- Bilder: `chat.send(text, bilder)` nimmt Blöcke `{type: "image", media_type, data}`. Alle vier Wege (Anthropic, OpenAI-kompatibel, Codex, Claude Code) senden sie, der Chat zeigt sie als Miniatur, der gespeicherte Verlauf enthält sie nicht. Einzelbilder eines Videos sind mehrere solche Blöcke; die CLIs bekommen je Antwort höchstens die zwölf jüngsten.
Jede Erweiterung bekommt mindestens eine Eval-Aufgabe.
Grund: Feedback-Chat, Onboarding, Referenzvideo und 3D-Szenen kommen als eigene Pakete und sollen die Schleife und die Adapter nicht anfassen müssen.
Verworfen: allgemeines Plugin-System; Werkzeuge, die mitten in der Antwort im Frontend laufen (die Karte deckt die bekannten Fälle ab).

**DA22 · 2026-12-22 · A17: Der Verlauf je Projekt liegt unter `chats/<SHA-256 des Projektpfads>.json` im App-Datenordner. Das Frontend speichert nach jeder Antwort und beim ersten Speichern eines neuen Projekts; beim Projektwechsel wechselt der Chat mit. Einen Wechsel erkennt es an der Projekt-Epoche der Engine (`project.epoch` im Snapshot), nicht am Pfad.**
Grund: Wer ein neues Projekt anlegt, chattet und danach zum ersten Mal speichert, erwartet den Verlauf nach dem Neustart; ein Speichern nur nach Antworten würde ihn verlieren. Die Epoche ändert sich auch, wenn der Agent oder ein MCP-Client ein Projekt öffnet, und bleibt bei „Speichern unter“ gleich; dieselbe Epoche verhindert, dass „Rückgängig“ ein Projekt in ein anderes zurückholt. Öffnet der Nutzer während einer Antwort ein anderes Projekt, stoppt sie, und ihre fertigen Schritte bleiben im Verlauf des alten Projekts. Öffnet der Agent selbst eines, läuft die Antwort weiter, und das Gespräch gehört danach zum neuen Projekt; ein dort schon gespeicherter Verlauf wird dabei ersetzt. Weil die Oberfläche einen Wechsel erst nach der Antwort erfahren kann, nennt jede Antwort die Epoche, mit der sie endete (`projectEpoch`). Bilder werden nie geschrieben, höchstens 200 Nachrichten bleiben und beginnen immer mit einer Nutzernachricht.
Verworfen: Verlauf in der Projektdatei (würde beim Weitergeben mitwandern); mehrere Gespräche je Projekt.

**DA23 · 2026-12-22 · A16: Der Systemprompt bekommt zwei Abschnitte aus `recipes.rs`, „Häufige Wünsche“ und „Abläufe“, je höchstens 1 200 Zeichen. Ein Test prüft, dass jeder genannte Befehl existiert.**
Grund: Beim Durchspielen von 14 Anfänger-Aufträgen über MCP führten vier Stellen still zu falschen Ergebnissen oder Suchen: Vorlagen beginnen an der Zeitmarke (ein „Fade Out“ am Anfang macht die Ebene für den Rest unsichtbar), neue Flächen liegen vorn, der Drehpunkt von Text liegt auf der Grundlinie, Farbnamen lehnt die Engine ab. Dazu nannten Werkzeugbeschreibungen `execute_command`, das der Agent nicht hat; `chat_tools.rs` ersetzt den Namen. Zwei Startvorschläge zeigen jetzt Einflug und Ausblenden, weil Szenenerkennung und Tempo ohne Videoclip ins Leere laufen.
Verworfen: eigene Werkzeuge je Wunsch; längere Anleitungen im Prompt (kosten bei jeder Anfrage).

**DA24 · 2026-12-22 · Beim Anbieterwechsel bleibt das Gespräch stehen. Lief es ganz oder teilweise auf dem eigenen Gerät (Adresse `localhost`), sendet der Chat es nicht an einen anderen Anbieter, sondern bietet „Neues Gespräch“ an.**
Grund: Der Verlauf geht mit jeder Anfrage mit. Wer Ollama oder LM Studio wählt, darf sich darauf verlassen, dass Inhalte auf dem Gerät bleiben (privacy.md).
Verworfen: Chat bei jedem Wechsel leeren (verliert Gespräche ohne Grund); Verlauf stillschweigend weglassen (das Modell antwortet dann ohne Zusammenhang).
Im KI-Studio (seit 2026-12-30): Es bietet neben dem neuen Chat auch die Zustimmung an. Sie gilt je Chat und Anbieter bis zu ihrer Stelle im Verlauf. Bleibt danach wieder etwas auf dem Gerät, fragt es erneut, auch wenn dieser Anbieter schon geantwortet hat.

**DA25 · 2026-12-23 · Führungen: Das Werkzeug `show_steps` beschreibt Schritte aus Anker, Text und Ziel (`done`). Anker stehen in einer JSON-Datei (`src/features/guide/lib/guide-anchors.json`), die Oberfläche und Rust gemeinsam nutzen; Bedienelemente bekommen sie über `guideAnchor()`. Ob ein Schritt erledigt ist, entscheidet nur der Projektstand.**
- Ablauf: `check.rs` prüft Anker, Ebenen, Zeiten, Werte und Reihenfolge, bevor die Karte erscheint. Passt etwas nicht, geht der Fehler zurück ans Modell, und die Antwort läuft weiter. „Mach du das“ führt dasselbe Ziel über `perform.rs` als einen Undo-Schritt aus; so können Text, Prüfung und Ausführung nicht auseinanderlaufen.
- Weg: Jeder Anker nennt in `via`, was vorher offen sein muss. Die App zeigt zuerst diesen Weg, dazu Hindernisse wie Wiedergabe, gesperrte Ebene, offenes Fenster oder Scrollen. Das Modell beschreibt solche Wege nicht.
- Rückgängig: Ein bleibendes Ziel (Keyframe, Ebene, Effekt), das wieder verschwindet, holt die Führung zu diesem Schritt zurück. Bei einem Projektwechsel endet sie, in einer anderen Komposition pausiert sie.
- Neuer Anker: Eintrag in der JSON-Datei und `guideAnchor("…")` am Element. `guide-anchors.test.ts` meldet fehlende und doppelte Anker.
Grund: Wer bisher nur Canva kannte, findet die Bedienelemente nicht über eine Beschreibung. CSS-Selektoren vom Modell brechen bei jeder Änderung der Oberfläche, und ein „Weiter“ ohne Prüfung lässt Anfänger mit einem falschen Ergebnis zurück.
Verworfen: eigenes Panel für Führungen (D18); freie Befehle je Schritt aus dem Modell (Text und Ausführung könnten sich widersprechen); Bibliothek für Produkttouren (prüft keinen Projektstand).

**DA26 · 2026-12-23 · Im KI-Chat wählt man zwischen „Mach es für mich“ und „Zeig mir wie“; die Wahl geht als Abschnitt im Systemprompt mit, ebenso der Stand einer laufenden Führung. Zehn fertige Führungen und „Erste Schritte“ laufen ohne KI, ohne Netz und ohne Pro.**
Grund: Die Wortwahl im Chat reicht meist, aber die Umschaltung macht die Möglichkeit sichtbar. Fragt jemand mitten in einer Führung nach, kennt die KI den Schritt und was dort noch fehlt. Bearbeitung ist frei (D03), also auch die Hilfe dazu; der Chat zeigt die Liste deshalb auch ohne Anbieter und nach der Testphase.
Verworfen: Führung beim ersten Start ungefragt beginnen (die Startseite lädt einmal dazu ein); eigene Modellanfrage nach jeder beendeten Führung (kostet und sagt nichts Neues).

**DA27 · 2026-12-23 · A20: Eine Stilvorlage wird auf dem Gerät ausgewertet. An das Modell gehen ein Stilprofil als Text und ein Kontaktbogen mit 9 Bildern (bei „Genau“ 16) zu 256 px, nie das Video und nie der Dateiname.**
Grund: Ein Video Bild für Bild zu senden kostet ein Vielfaches und liefert keine Zeiten. Der Bogen kostet mit Claude Sonnet 5.5 rund 0,1 bis 0,2 Cent; Tempo, Schnitt, Beschleunigung und Farben kommen genauer aus der Messung. Damit reicht das Profil auch für Modelle ohne Bilder. Vor dem Senden zeigt die Karte genau, was mitgeht.
Grenze: Ausgewertet werden höchstens 60 s am Stück und 45 s Rechenzeit. Realfilm lässt sich nur in Aufbau, Farben und Schnitt nachempfinden.
Verworfen: Video an ein Modell mit Videoeingang senden (nur ein Anbieter, teuer, Datenschutz); nur Bilder ohne Messwerte (Modelle schätzen Zeiten daraus falsch); eigener Dialog außerhalb des Chats.

**DA28 · 2026-12-23 · A20: Liegt eine Stilvorlage im Gespräch, bekommt das Modell das Werkzeug `compare_style`. Es misst die Komposition mit derselben Auswertung wie die Vorlage, nennt Abweichungen mit Abhilfe und zeigt einen Kontaktbogen. Es ersetzt dort `render_preview`.**
Grund: Das Profil beschreibt zusammenhängende Bewegung im ganzen Bild, das Modell setzt einzelne Keyframes. Ohne Rückmeldung traf es Tempo, Ruhe und Beschleunigung nur zufällig, und zwei Einzelbilder zeigen davon nichts. Ein Vergleich kostet so viel wie ein Prüfbild und dauerte auf dem Testrechner bei 4 bis 30 s langen Kompositionen unter 2 s.
Grenze: Die Messwerte liegen bei der Auswertung im Zwischenspeicher (höchstens 40). Fehlt der Eintrag oder dauert die Messung länger als 45 s, verweist das Werkzeug auf `render_preview`. Der externe MCP-Zugang bietet es nicht an, dort gibt es keine Stilvorlagen.
Verworfen: das Werkzeug immer anbieten (kostet in jedem Gespräch Tokens); die Abweichungen ohne Zutun des Modells beheben (Geschmack und Nutzerwunsch gehen vor).

**DA29 · 2026-12-23 · Das Profil „Claude (über Claude Code)“ aus DA19 ist ab 1.6.0 ausgeblendet. Der Code bleibt; `CLAUDE_CODE_PROFILE` in `src-tauri/src/ai/profiles.rs` schaltet es ein.**
Grund: DA19 verlangt vor einem Release, dass der Anbieter der App den Commercial Terms von Anthropic zustimmt. Das ist nicht geklärt. „ChatGPT (über Codex)“, eigene API-Schlüssel (auch von Anthropic) und der MCP-Zugang sind nicht betroffen.
Umsetzung: Die App bietet das Profil nicht an und lehnt es bei Prüfung, Modellliste und Antwort ab, bevor ein Programm startet. Die Oberfläche richtet sich nach der Anbieterliste der App; wer das Profil gespeichert hat, landet bei der normalen Auswahl und behält den Verlauf.
Zum Einschalten fehlt: 1. Der Anbieter der App stimmt den Commercial Terms zu und prüft die übrigen Bedingungen aus DA19 erneut. 2. Konstante auf `true` setzen. 3. In `privacy.md` Claude Code als Weg zu Anthropic wieder nennen (Tabelle, Anmeldeprüfung, Zugangsdaten, temporärer Ordner) und Schritt 6a in `acceptance.md` ergänzen.
Ergänzung 2026-12-29: Die Konstante hängt am Cargo-Feature `claude-code`, das aus ist und das kein Release- oder CI-Build einschaltet; eigene Entwicklungsbuilds können es mit `--features claude-code` nutzen.
Verworfen: Schalter in den Einstellungen oder als Umgebungsvariable (macht das Profil für Nutzer startbar); Code entfernen (müsste nach der Zustimmung neu gebaut werden).

**DF01 · 2026-12-23 · Probleme melden: ein Formular für beide Wege. Die Karte `draft_issue` füllt dasselbe `FeedbackDraftForm` aus, das ohne KI leer im selben Panel erscheint. Technische Angaben ergänzt die App, nicht das Modell.**
Grund: Neue Nutzer kennen weder GitHub noch Fachbegriffe, und ohne Lizenz, Anmeldung oder Netz muss die Meldung trotzdem gelingen. Das Formular ist ein eigenes Panel neben dem Chat (`chat-dock.tsx`), damit auch ein Absturz des Chats meldbar bleibt. Einstiege: Hilfe-Menü und Befehlssuche, dazu „Problem melden“ an Fehlermeldungen, abgestürzten Bereichen, fehlgeschlagenen Exporten und der Absturzseite.
Verworfen: zweites Panel mit eigenem Chat; Version und System vom Modell erfragen lassen.

**DF02 · 2026-12-23 · Alles läuft vor Anzeige und Versand durch einen Filter (`redact-secrets.ts`, `redact.ts`): Schlüssel, Pfade, Adressen, Benutzername und alle Namen und Texte aus dem offenen Projekt. Alltagswörter wie „Titel“ oder „Hintergrund“ bleiben. Das Bild der App entsteht aus einer bereinigten Kopie der Oberfläche; Medien sind darin nie enthalten.**
Grund: Die Meldungen sind öffentlich. Ein echter Bildschirmabgriff müsste Medien nachträglich schwärzen und bräuchte auf macOS eine Freigabe. Antwortet die Engine nicht, sind die Projektnamen unbekannt: Dann warnt das Formular und bietet kein Bild an.
Grenze: Namen von Personen, die der Nutzer selbst schreibt, erkennt der Filter nicht. Die KI ist angewiesen, sie wegzulassen, und die Vorschau zeigt genau den gesendeten Text.
Verworfen: natives Fensterbild je Plattform; Paket für Bildschirmfotos.

**DF03 · 2026-12-23 · Senden: vorausgefülltes GitHub-Formular im Browser; mit angemeldeter GitHub-CLI zusätzlich „Direkt senden“. Ohne Konto: Text kopieren oder Datei speichern. Ähnliche Meldungen vergleicht die App lokal mit der öffentlichen Liste offener Issues.**
Grund: Windows öffnet über die Shell nur Adressen bis rund 2 000 Zeichen (Electron dokumentiert 2 081). Längere Meldungen gehen deshalb über eine einmalige Weiterleitung auf `127.0.0.1` mit Zufallspfad. GitHub selbst nimmt etwa 8 000 Zeichen; darüber kürzt die App zuerst die Fehlermeldungen und bietet den ganzen Text zum Kopieren an. Antwortet GitHub beim direkten Senden nicht, sucht die App vor dem nächsten Versuch nach derselben Meldung, damit sie nicht doppelt entsteht. Die GitHub-Suche bekäme den Text des Nutzers zu sehen, die Liste nicht.
Verworfen: eigener Meldeserver; Anmeldung bei GitHub in der App; `?template=` (greift erst, wenn die Vorlagen auf `main` liegen).

**DS01 · 2026-12-23 · Add-ons für Kurzvideos entstehen in der Engine (`cmd/addons`), aus einem Katalog in `presets/addons.json`. Oberfläche, MCP-Zugang und KI-Agent rufen dieselben Befehle auf (`addon.list`, `addon.create`, `addon.update`, `addon.read`).**
Grund: Der Agent hat keinen Zugriff auf Code der Oberfläche, und nur die Engine kennt die genauen Plätze der Wörter, auch bei rechts-nach-links-Schrift, Umbrüchen und Ersatzschriften. Der Dialog entsteht aus dem Katalog, ein neues Add-on braucht deshalb keine eigene Oberfläche.
Ein Add-on ist eine Komposition mit normalen Ebenen, im Video liegt sie als eine Ebene. So lässt es sich als Ganzes verschieben und kürzen, und beim Ändern bleibt diese Ebene stehen. Die Einstellungen stehen in der Komposition, damit sie Speichern und Weitergeben überstehen.
Die Live-Vorschau rendert dieselbe Engine in einer Kopie des Projekts; sie kann vom Export nicht abweichen.
Verworfen: Add-ons in TypeScript wie bisher beim Text Match Cut (für den Agenten unerreichbar, Text wird im Browser anders vermessen); Ebenen direkt in das Video streuen (nicht mehr als Ganzes änderbar); eine Vorschau in HTML (zweite Darstellung, die abweichen kann); Marker mit Expressions statt Keyframes (für Anfänger nicht bearbeitbar).

## Features aus Open Source

**D20 · 2026-12-11 · Aus GPL-Projekten und aus Remotion werden nur Ideen übernommen, kein Code und keine Assets; MIT/BSD/Apache-Code nur mit Eintrag in `NOTICE`.**
Grund: GPL-Code würde die Apache-2.0-Lizenz des Repositories brechen; Remotions Lizenz ist nicht frei.
Verworfen: Einbinden von GPL-Bibliotheken als getrennter Prozess.

**D21 · 2026-12-11 · Zuerst Abläufe für Funktionen bauen, die die Engine schon hat: Szenenerkennung, Vektorisieren, Stabilisieren, Schnittlisten-Austausch.**
Grund: Kleine PRs mit sichtbarem Nutzen; die Rechenkerne sind vorhanden und getestet.
Verworfen: Mit neuen Rechenkernen beginnen.

**D22 · 2026-12-11 · Untertitel aus Sprache laufen über die Anbieterschicht (`/audio/transcriptions`), nicht über eine eingebettete Whisper-Bibliothek.**
Grund: Keine neue native C++-Abhängigkeit und kein Modell-Download im Installer; lokale Server bleiben möglich.
Verworfen: whisper.cpp direkt in die App binden.

**D23 · 2026-12-11 · Lautheitsmessung wird aus ITU-R BS.1770 selbst umgesetzt.**
Grund: Der Engine-Workspace hält Codecs und Signalverarbeitung als eigenen Code ohne `unsafe`.
Verworfen: Fremde Bibliothek einbinden.

**D24 · 2026-12-11 · Nicht übernommen: OpenFX-Host, Knoteneditor, Stock-Medien-Suche, Multicam.**
Grund: OpenFX braucht `unsafe`-FFI, der Knoteneditor ein zweites Bedienmodell; die anderen beiden liegen außerhalb des Motion-Design-Fokus.
Verworfen: Aufnahme in Workstream C.

**D25 · 2026-12-11 · Die ruhende Feature-Recherche (`.feature-research/2026-11-14/`, `docs/feature-decisions.md`) bleibt abgeschlossen; nur F03 wird als C6 wieder aufgenommen.**
Grund: Datengetriebene Varianten sind der stärkste Kaufgrund neben dem Agenten und passen zu Pro.
Verworfen: Die zurückgestellten N-Ideen pauschal freigeben.

**D26 · 2026-12-11 · C1 ergänzt `layer.sceneEditDetection` um eine reine `detect`-Vorschau und vorgegebene `cuts` zum Anwenden.**
Grund: Die vorhandene Analyse wendet ihre Ergebnisse sofort an; ohne diese kleine Ergänzung sind Vorschau und folgenloser Abbruch nicht möglich. Das Anwenden bleibt im bestehenden Engine-Befehl und kann beim Teilen mit der Spurzuordnung in einem Undo-Schritt gebündelt werden.
Verworfen: Änderungen anwenden und beim Abbruch rückgängig machen; Schnittzeiten im Editor mit mehreren Einzelbefehlen nachbauen.

## Begriffe

**DG01 · 2026-12-22 · Alle Fachbegriffe stehen in einer JSON-Datei (`src/components/glossary/lib/glossary.json`). Die Oberfläche importiert sie typisiert, das Werkzeug `explain_term` des Agenten bindet dieselbe Datei beim Bauen ein.**
Grund: Tooltips, Glossar, KI-Chat und das spätere Onboarding sollen denselben Text zeigen. Je Begriff gibt es höchstens einen Satz und einen Canva-Vergleich; ein Test prüft Länge, Verweise und fehlende Einträge.
Verworfen: Texte in den Komponenten; zweite Liste in Rust.

**DG02 · 2026-12-22 · Erklärungen erscheinen in den vorhandenen Tooltips nach 450 ms Verweilen. F1 öffnet das Glossar in der CommandPalette beim Begriff des fokussierten Felds; in Dialogen erklärt F1 direkt am Feld. Abschaltbar unter „Darstellung“.**
Grund: Beim schnellen Überfahren soll nichts aufspringen, und Beschriftungen bekommen keine zusätzlichen Tab-Stopps. F1 öffnete bisher die englische Hilfe der Engine im Browser.
Verworfen: Fragezeichen neben jedem Feld; eigenes Hilfefenster; Erklärung ohne Verzögerung.

**DG03 · 2026-12-22 · Eigenschaften der Engine heißen in der Oberfläche deutsch („Ankerpunkt“ statt „Anchor Point“); übersetzt wird nur beim Einlesen, zentral in `src/editor/inspector/lib/property-labels.json`. Pfade, Expressions und Befehle bleiben englisch, das Glossar findet beide Namen.**
Grund: Anfänger verstehen die Namen, und Anleitungen aus dem Netz passen weiter. Namen, die der Nutzer vergeben kann (Formen, Masken, Textanimatoren, Effekte, Ordner), bleiben unverändert; nur nummerierte Vorgaben wie „Mask 1“ und die Ordner „Solids“ und „Precomps“ erscheinen deutsch. Sehr spezielle Effektparameter und Füllmethoden behalten vorerst ihren englischen Namen. Beschriftungen im Inspector haben zwei Zeilen, damit bei 1000x700 und 150 % kein Eigenschaftsname abgeschnitten wird.
Verworfen: Übersetzen in der Engine (bricht Expressions und Skripte).

## Tages-Reviews

**D27 · 2026-12-11 · Workstream B ist der Engpass bis Go-live; Stream A übernimmt nach A10 die Pakete B1 und B10 und stellt A11–A14 dahinter. In Stream B rückt B3 direkt hinter B8.**
Grund: Sechs von neun Gates hängen an B, dort ist erst B2 gemergt; die Gates aus A sind im Code erfüllt. B1 und die offenen Prüfungen aus A7 liegen im Code von Stream A.
Verworfen: A11–A14 zuerst fertigstellen; sie sind kein Gate.

**D28 · 2026-12-11 · C6 (Varianten aus CSV) folgt direkt auf C3; die Erstabnahme bekommt ein eigenes Paket B10.**
Grund: Die Stapelausgabe gehört laut D03 zum Pro-Umfang und muss zum Verkaufsstart vorhanden sein; das Gate „Erstabnahme" hatte bisher kein Paket.
Verworfen: C-Pakete weiter in Nummernfolge; Abnahme ohne festes Protokoll.

**D29 · 2026-12-11 · Workstream C wird um C9–C13 ergänzt (Proxy-Medien, Medien neu verknüpfen, Tempo/Standbild/Rückwärts, Audio zu Keyframes, Keyframes glätten und streuen). Workstream A bekommt keine weiteren Pakete, solange A11–A14 offen sind.**
Grund: Für alle fünf hat die Engine den Befehl, im Editor fehlt der Ablauf (D21); Vorbilder sind GPL-Projekte, übernommen wird nur die Idee (D20).
Verworfen: Bewegungsverfolgung als Paket (im Viewer schon angebunden); Überwachter Ordner (kein Vorbild mit erkennbarem Nutzen für Motion Design).

**D30 · 2026-12-12 · Abhängigkeiten müssen permissiv lizenziert sein; unveränderte MPL-2.0-Registry-Crates sind nur über eine namentliche Allowlist zulässig, OFL-1.1 nur für `@fontsource-variable/inter`. Der Bericht `src/generated/third-party-licenses.txt` entsteht in `bun run build`, wird nicht eingecheckt und steht in der App unter „Lizenzen und Quellen“.**
Grund: Die MPL-2.0-Pakete aus Tauri/CSS und Symphonia sind ohne Lizenzverschlechterung nicht ersetzbar. MPL-2.0 erlaubt das Gesamtwerk unter Apache-2.0, verlangt aber Quellhinweis und Lizenztext für jeden Empfänger sowie die Offenlegung geänderter MPL-Dateien; die Allowlist verlangt daher Registry-Quellen, Repository-URL und vollständigen MPL-Text. SPDX-`OR` wählt deterministisch eine bekannte permissive Option, bei `AND` muss jeder Teil bestehen; andere Copyleft-Lizenzen, unbekannte Ausdrücke und fehlende Angaben brechen den Build ab. Optionale npm-Abhängigkeiten unterscheiden sich je Plattform, deshalb erzeugt jeder Build seinen eigenen Bericht statt einer eingecheckten Datei, die nur für eine Plattform stimmt.
Verworfen: Alle Copyleft-Optionen ablehnen und Tauri/CSS sowie Audio-Dekodierung ersetzen; LGPL trotz statischer Verknüpfung erlauben; alle OFL-Pakete pauschal zulassen; den Bericht einchecken (aus Stream B übernommen als D27-Entwurf, Nummer war bereits vergeben).

**D31 · 2026-12-12 · B3: Die Pro-Schranke gilt nur in Builds mit öffentlichem Lizenzschlüssel; Lizenzschlüssel sind `payload.signature` oder die JSON-Hülle aus der Lizenzdatei; der Kauf-Link ist bis B4 `https://l8editor.app/pro`.**
Grund: Eigenbauten aus dem Quelltext können keine Lizenz prüfen und sollen voll nutzbar bleiben (Open Core). Beide Schlüsselformen tragen dieselbe signierte Nutzlast, so reicht ein Prüfpfad. Die Testphase beginnt beim ersten Statusabruf und liegt im Schlüsselbund, damit eine Neuinstallation sie nicht zurücksetzt.
Verworfen: Schranke nur in der Oberfläche; Testphase als Datei im App-Verzeichnis.

**D32 · 2026-12-12 · C2 ergänzt `layer.autoTrace` um eine schreibfreie Vorschau und `output: "shape"`; die bestehende Maskenausgabe bleibt Standard. Die erste Version zeichnet am aktuellen Frame die Luminanz mit einem schwarzen Even-Odd-Pfad-Fill nach.**
Grund: Die Masken des vorhandenen Befehls erfüllen die Akzeptanz einer Formebene nicht; anwenden und beim Abbruch rückgängig machen würde die Historie verändern. Eine Luminanzspur eignet sich für Fotos und transparente Bilder ohne zusätzliche Kanalwahl.
Verworfen: Masken auf einer Farbfläche als Formebene ausgeben; animierte oder mehrfarbige Vektorisierung.

**D33 · 2026-12-12 · C3 zeigt die Stabilisierung im Effekt selbst statt in einem eigenen Dialog; `warp.status` liefert zusätzlich `outcome`, den Ausgang der letzten Analyse.**
Grund: Stärke und Zuschnitt sind bereits Parameter des Effekts, ein Dialog würde sie doppeln. Die Desktop-App leitet Engine-Toasts nicht weiter, ohne `outcome` bliebe ein Fehlschlag stumm. Die gespeicherte Analyse (`analysis`, `analysisKey`) wird im Inspektor ausgeblendet.
Verworfen: Abbruch über `tracking_requests.rs` (die Analyse läuft im Hintergrund und hat mit `warp.cancel` einen eigenen Abbruch); Engine-Toasts allgemein an die Oberfläche durchreichen (eigenes Paket).

**D34 · 2026-12-12 · B7: Die Rechtstexte liegen als Markdown-Entwürfe in `docs/product/` (`imprint.md`, `privacy.md`, `license-terms.md`); B6 rendert die Website-Seiten daraus. Die Lizenz gilt für eine Person auf allen eigenen Geräten; Erstattung freiwillig 14 Tage.**
Grund: Das Repository `l8editor-website` existiert noch nicht und hat keinen Remote; Entwürfe im Hauptrepository sind per PR prüfbar und bleiben die einzige Quelle. Personenbindung passt zur Lizenz ohne Gerätekennung (D04) und braucht keine Aktivierungszählung.
Verworfen: Gerätezahl begrenzen (bräuchte ein Backend mit Zustand); Texte direkt als Next.js-Seiten ohne Vorlage im Hauptrepository.

**D35 · 2026-12-12 · B4: Die Lizenz trägt als `issued` das Kaufdatum und gilt für jeden Build bis `updatesUntil`, auch für Builds vor dem Kauf; die App tauscht einen Kaufschlüssel einmal bei `https://l8editor.app/api/license` gegen die signierte Lizenz.**
Grund: Wer nach der Testphase kauft, hat fast immer einen Build, der älter als der Kauf ist; die bisherige Prüfung `issued > Build-Datum` hätte genau diese Käufer abgewiesen und widersprach D04. Der Tausch in der App erspart den Umweg über die Lizenzdatei; ohne Netz bleibt die Datei von `/license`.
Verworfen: Ausstellungsdatum auf den Build-Tag zurückdatieren (die App kennt ihn beim Kauf nicht); Polar direkt aus der App fragen (D05).

**D36 · 2026-12-12 · C6 legt je CSV-Zeile eine eigene Komposition „<Vorlage> · <ID>“ mit einer Instanz der Vorlage und einen Renderauftrag an; Spalten werden per Name den Essential-Graphics-Feldern zugeordnet, `id` ist Pflicht, höchstens 50 Zeilen. Absatztext, der seine Box verlässt, blockiert die Zeile; Punkttext breiter als die Komposition ist eine Warnung mit Bestätigung. Die Pro-Schranke sitzt im Tauri-Befehl `variants_queue`; der generische Engine-Aufruf lehnt jeden Aufruf ab, der `variants.queue` direkt, in Batch-Schritten oder in Skripten nennt.**
Grund: So nutzt C6 nur vorhandene Befehle (Essential Graphics, Render-Queue), und jede Variante bleibt sichtbar, korrigierbar und per Undo entfernbar. Der Überlauf nutzt denselben Textlayout-Pfad wie der Renderer. Eine leere Zelle übernimmt den Wert der Vorlage. Vorhandene Zieldateien und Varianten blockieren, es wird nichts überschrieben (Entscheidung Fable).
Verworfen: Overrides je Renderauftrag in der Engine (ändert Queue-Datenmodell und Projektdatei); Spaltenzuordnung per Oberfläche; automatisches Verkleinern von Text; die Schranke nur in der Oberfläche.

**D37 · 2026-12-12 · C7: Import und Export von Schnittlisten laufen über einen gemeinsamen Dialog unter Datei; Export nutzt die geöffnete Komposition, Standardformat OpenTimelineIO, nicht übertragbare Ebenen werden standardmäßig weggelassen und im Bericht genannt, Vorrendern als ProRes 4444 ist wählbar. Die Engine-Hinweise erscheinen im Bericht unübersetzt.**
Grund: Die Engine (`crates/interchange`) kann alle sechs Formate bereits; der Dialog braucht nur Ziel, Format und den Umgang mit nicht darstellbaren Ebenen. Weglassen hält den Export schnell und der Bericht macht die Lücke sichtbar; Vorrendern kann Minuten dauern. Die Hinweise sind frei formuliert und enthalten Ebenennamen, eine Übersetzung bräuchte Codes in der Engine.
Verworfen: eigener Dialog je Richtung; Kompositionswahl im Dialog (die geöffnete Komposition genügt); Export im Hintergrund als Job (der Bericht bräuchte dann die Job-Ablage).

**D38 · 2026-12-12 · C10: Fehlende Medien werden im Öffnungshinweis neu verknüpft. Die Ordnersuche nutzt `file.relinkFootage` nur als Trockenlauf (eindeutiger Dateiname, passende Metadaten); übernommen wird erst nach Bestätigung, zusammen mit den von Hand gewählten Dateien, als ein `engine.batch` aus `footage.relink`-Schritten.**
Grund: So entsteht ein Undo-Schritt für Ordnertreffer und Handauswahl, ohne neuen Engine-Befehl. `footage.relink` verknüpft zusätzlich Dateien, die mit derselben Datei umgezogen sind; mehrdeutige Treffer bleiben offen und werden von Hand gewählt.
Verworfen: `file.relinkFootage` direkt anwenden (keine Bestätigung, Handauswahl wäre ein zweiter Undo-Schritt); eigener Dialog oder Palettenbefehl (der vorhandene Hinweis ist der eine Ort).

**D39 · 2026-12-12 · C9 nutzt nur die vorhandenen Proxy-Befehle: „Proxy erstellen“ gibt es für Kompositionen (Renderauftrag mit Nachaktion „Als Proxy setzen“, sofort gerendert), Footage bekommt eine vorhandene Datei per „Proxy-Datei wählen …“. Umschalten und Entfernen gelten für beide. Export und Renderliste ohne Vorlage nutzen immer das Original (`ProxyUse::UseNone`).**
Grund: `file.createProxy` rendert nur Kompositionen; ein Transcode für Medien wäre ein eigenes Engine-Paket mit Job, Abbruch, Zielordner, Alpha und Farbraum (C9b). Der Export erzwingt schon `UseNone`, die Oberfläche sagt es einmal im Proxy-Menü (Entscheidung Fable).
Verworfen: Footage-Transcode jetzt mitbauen; Proxy-Schalter am Listeneintrag selbst (zweiter Ort neben dem Menü).

**D40 · 2026-12-12 · C11: Tempo, Rückwärts und Standbild sitzen in den Clip-Einstellungen der Spur-Timeline und rufen je einen vorhandenen Befehl (`layer.timeStretch` mit `percent` und `hold: in`, `layer.timeReverse`, `layer.freezeFrame`). Tempo ist der Kehrwert der Dehnung (50 % Tempo = 200 % Dehnung); das Vorzeichen der Dehnung bleibt, damit ein rückwärts laufender Clip rückwärts bleibt.**
Grund: Die Engine kann alles schon, jede Aktion ist ein Undo-Schritt. Prozent Tempo ist für Schnittnutzer verständlicher als Dehnung. Standbild nur für Footage und Kompositionen, weil die Engine Zeit-Remapping nur dort erlaubt.
Verworfen: Tempo in den Entwurf von Spur/Anfang/Ende aufnehmen (zwei Befehle, zwei Undo-Schritte); eigener Dialog für Time Stretch (zweiter Ort für denselben Wert).

**D41 · 2026-12-12 · Tagesreview: Bis zum Go-live arbeitet Stream A in der Reihenfolge C4, Screenshots (A14, C6, C9, C11), A15, C3b, C12–C15, A16, C16, C5, C9b, C8. Neu sind A15–A17 und C14–C18; A17, C17 und C18 kommen nach dem Go-live. B5 und B9 bleiben für Agenten gesperrt.**
Grund: Alle Gates warten auf den Nutzer oder auf signierte Builds; Agentenarbeit zählt nur, wenn sie die Abnahme absichert (A15 für das lokale Modell, C3b und Screenshots für gemergte Pakete) oder mit wenig Aufwand sichtbaren Nutzen bringt (Abläufe zu vorhandenen Engine-Befehlen). Neue Engine-Arbeit (C5, C8, C9b) ist kein Gate und steht deshalb hinten.
Verworfen: Workstream A als abgeschlossen behandeln (das Gate „lokales Modell" ist nur gegen einen Testserver geprüft); C5 und C8 vor den kleinen Abläufen; Überwachter Ordner und Inhaltsbasierte Füllung als Pakete (kein Open-Source-Vorbild bzw. Modellfrage wie C17).

**D42 · 2026-12-12 · C4: Untertitel aus Sprache laufen über ein OpenAI-kompatibles Profil. Die Engine schreibt mit dem Abfragebefehl `audio.speechMix` die ganze Komposition als 16-kHz-Mono-PCM-WAV in eine temporäre Datei; Rust (`ai_transcribe`) lädt sie per selbst gebautem Multipart an `/audio/transcriptions` mit `response_format=srt` und gibt den Text in das vorhandene SRT-Feld, Vorschau und bestätigter Import bleiben unverändert.**
Grund: Keine neue Abhängigkeit (reqwest ohne `multipart`-Feature, WAV von Hand), der API-Key bleibt in Rust, Zeiten zählen ab Kompositionsbeginn wie beim SRT-Import. 16 kHz Mono reicht für Sprache; die Grenze von 10 Minuten bleibt unter 25 MB und passt zu höchstens 200 Untertiteln im Import. Nur das Profil „Eigener Endpunkt“ wird angeboten, weil Ollama und LM Studio `/audio/transcriptions` nicht haben.
Verworfen: Ton über die Renderliste rendern (legt einen Renderauftrag im Projekt an); WAV als Base64 durch die Engine-Antwort reichen (doppelter Speicher); Arbeitsbereich statt ganzer Komposition (SRT-Zeiten müssten verschoben werden); `verbose_json` anfragen und SRT selbst bauen (erst nötig, wenn Modelle ohne SRT-Ausgabe gefragt sind).

**D43 · 2026-12-12 · A15: Beim Wechsel auf ein Modell eines OpenAI-kompatiblen Profils prüft Rust (`ai_model_tools`) einmal mit einer Probeanfrage, die nur das Werkzeug `get_project` anbietet. Werkzeugaufruf heißt geeignet, reiner Text oder HTTP 400/422 mit einem Hinweis auf Werkzeuge heißt ungeeignet; das Ergebnis gilt je Basis-URL und Modell bis zum Neustart, „Erneut versuchen“ im Hinweis prüft neu. Eine abgeschnittene Antwort und andere Fehler, etwa ein nicht erreichbarer Server, sperren nicht und werden nicht gemerkt.**
Grund: Ollama lehnt `tools` für Modelle ohne Werkzeugvorlage mit 400 ab, andere Server antworten nur mit Text; beides führte bisher zu einem stummen Verlauf. Die Basis-URL im Schlüssel trennt Ergebnisse, wenn der eigene Endpunkt wechselt. Ein Fehler der Probe darf das Senden nicht sperren, sonst blockiert ein kurz hängender Server den Chat; der Chat zeigt den Fehler dann selbst.
Verworfen: Ergebnis dauerhaft speichern (Modelle werden unter gleichem Namen neu gezogen); Senden während der Probe sperren (lokale Modelle laden bis zu Sekunden); Modell-Empfehlungsliste; Prüfung für Anthropic.

**D44 · 2026-12-12 · C3b: Warp-Stabilizer- und 3D-Kamera-Analyse einer Precomp-Ebene laufen nur über die Bilder, die die Precomp abdeckt: führende Bilder vor ihrem Beginn fallen weg, die Analyse endet beim ersten Bild nach ihrem Ende.**
Grund: Der Renderer liefert außerhalb der Precomp kein Bild, die Analyse brach dann mit „no frame at …“ ab. Die Prüfung nutzt `nested_time` wie der Renderer, deshalb stimmen Dehnung und Time Remap überein; der Bildbereich bleibt zusammenhängend, wie es der Analyzer braucht.
Verworfen: fehlende Bilder überspringen (Lücken verfälschen die Bewegung); Fehler in eine Meldung übersetzen (die Analyse wäre weiter unmöglich).

**D45 · 2026-12-12 · C12: Die Bindung einer Eigenschaft an den Ton setzt die Engine selbst: `keys.audioToKeyframes` nimmt optional `bind {layer, path, strength}` und setzt nach der Null-Ebene den Ausdruck `value + <Both Channels> * Stärke` (bei Vektoren auf jede Achse) im selben Undo-Schritt. Gebunden werden nur Skalierung, Position, Drehung und Deckkraft der einen gewählten Ebene.**
Grund: Nur die Engine kennt den Namen der neuen Null-Ebene („Audio Amplitude 2“ bei einer zweiten), der Verweis entsteht deshalb über denselben Weg wie das Pick-Whip und bleibt eindeutig. Ein `engine.batch` aus dem Frontend müsste den Namen raten. Die Tonprüfung nutzt `hasAudio` der Ebenen und sperrt den Dialog mit einer Erklärung.
Verworfen: Ausdruck im Frontend über `engine.batch` bauen (Name der Null-Ebene unbekannt); Peak-Muster erweitern (anderer Zweck, feste Keyframes statt Ton); freie Wahl jeder Eigenschaft (erst nötig, wenn gefragt).

**D46 · 2026-12-12 · C13: Die Vorschau für Glätten und Streuen rechnet die Engine: `keys.smooth` und `keys.wiggle` nehmen `preview: true` und geben je Eigenschaft die abgetastete Kurve vorher und nachher (höchstens 240 Punkte, Compzeit) samt Keyframe-Anzahl zurück, ohne Projekt, Auswahl oder Verlauf zu ändern. Vorschau und Anwenden teilen dieselbe Planung (`plan_selection`), Streuen nutzt den festen Startwert, deshalb setzt „Anwenden“ genau die gezeigte Kurve.**
Grund: Die Algorithmen liegen nur in Rust; eine Kopie im Frontend würde abweichen. Ausführen und Rückgängig als Vorschau würde Verlauf und Auswahl berühren. Streuen läuft zeitlich (`apply: temporal`), weil das für jede Eigenschaft gilt, räumlich nur für Position.
Verworfen: eigener Abfragebefehl je Assistent (zwei Befehle mehr für dieselbe Rechnung); Vorschau im Kurveneditor (der Dialog bleibt ein Ort); Würfeln eines neuen Startwerts (erst nötig, wenn gefragt).

**D47 · 2026-12-12 · C14: „Standbild exportieren …“ ist ein Eintrag mit einem nativen Speichern-Dialog; die Endung der gewählten Datei wählt den Befehl (`.png` → `comp.saveFrameAs`, `.psd` → `comp.saveFrameAsPsd`, `.exr` → `comp.saveFrameAsExr`). Die Zeitmarke wird als `time` mitgegeben, der Vorgabename ist „<Komposition> <Zeitcode>.png“ mit `-` statt `:`.**
Grund: Jede Funktion einmal in der Oberfläche; die drei Engine-Befehle sind dieselbe Aufgabe in drei Formaten. PSD und EXR sind deshalb in der Befehlssuche ausgeblendet und öffnen über Tastenkürzel denselben Dialog.
Verworfen: eigener Dialog mit Formatauswahl vor dem Speichern-Dialog (ein Schritt mehr ohne Gewinn); drei Menüeinträge (doppelte Funktion); Endungsweiche in der Engine (das Frontend kennt das Ziel bereits).

**D48 · 2026-12-12 · C15: Ausrichten und Verteilen sitzen als ein Popover hinter der Schaltfläche „Ausrichten“ in der Vorschau-Leiste des Viewers. Vorgabe für den Bezug ist „Auswahl“; die Befehle bekommen die gewählten Ebenen ausdrücklich als `layers`. Verteilen nutzt die Mitten (`hcenter`, `vcenter`).**
Grund: Ausrichten wirkt im Bild, deshalb gehört es zum Viewer neben Einrasten und Raster; ein Popover hält die Leiste mit acht Aktionen schmal. Jede Funktion bleibt an einem Ort, deshalb sind die Engine-Befehle in der Befehlssuche ausgeblendet.
Verworfen: acht Schaltflächen direkt in der Leiste (zu breit neben Zoom und Füllung); Platz im Inspector (der zeigt Eigenschaften einer Ebene, nicht Mehrfachauswahl); Verteilen nach Kanten (erst nötig, wenn gefragt).

**D49 · 2026-12-22 · Paketkanäle und Eigenbau: Ein Release-Build ohne Updater-Schlüssel ist erlaubt und enthält keinen Updater. Paketmanager legen `managed-by-package-manager` neben die App-Datei und schalten den Updater damit ab. Die Manifeste liegen erzeugt im Repository, eingereicht wird nichts.**
Grund: Ein frischer Klon muss ohne Secrets Installer bauen. Der automatische Updater würde bei Scoop, Arch und Flatpak eine zweite Installation anlegen oder an fehlenden Rechten scheitern. Scoop und Homebrew können direkt aus diesem Repository installieren.
Verworfen: Umgebungsvariable statt Datei (gilt nicht zuverlässig beim Start über das Startmenü); eigener Build je Kanal (mehr Artefakte ohne Gewinn); Manifeste nur als CI-Artefakt (kein Befehl, den Anwender nutzen können).

**D50 · 2026-12-22 · Die Vorschau rendert weiter auf der CPU mit höchstens 16 Workern. Der GPU-Pfad der Engine bleibt für die Wiedergabe ungenutzt.**
Grund: Auf der Intel UHD 770 ist die GPU langsamer. Demo in 1080p: GPU 14,8/24,6/32,1 FPS bei 1/2/4 gleichzeitigen Frames, CPU 43,8/83,4/72,1/114,0 FPS bei 4/10/16/22 Workern. Video mit sieben bewegten Ebenen: GPU 3,1 FPS, CPU 5,1/10,9/15,2/14,4 FPS. Beim schweren Projekt bringen mehr als 16 Worker nichts mehr, belegen aber je Bild zusätzlichen Arbeitsspeicher.
Verworfen: GPU als Standard für die Vorschau; 22 Worker, weil nur die leichte Demo davon profitiert; automatische Wahl je Rechner (erst nötig, wenn Messwerte von Rechnern mit eigener Grafikkarte vorliegen).

**D53 · 2026-12-23 · Einstellungen: Eine Seite mit Suche und 13 Bereichen ersetzt Popover und Einzelseiten (`/settings/<bereich>`). Engine-Werte bleiben in der Engine (`prefs.json`, `shortcuts.json` im Ordner `engine` neben den App-Daten), alles andere liegt im Browser-Speicher der App. Sicherungen, Absturz-Wiederherstellung und Tastenkürzel laufen über die vorhandenen Engine-Funktionen.**
Grund: Die App startete die Engine ohne Speicherort, deshalb gingen Einstellungen, Kürzel und Sicherungen bei jedem Neustart verloren. Ein Katalog (`src/features/settings/lib/catalogue.ts`) speist Seite, Suche, Befehlszentrale, Zurücksetzen und die Exportdatei, damit nichts doppelt gepflegt wird. Ordnerpfade, Schlüssel, Lizenz und die Projektliste stehen nie in der Exportdatei.
Vorlagen: Der Standard „l8editor“ folgt After Effects, nur Strg+Y wiederholt wie in jedem Windows-Programm (Entscheidung vom 23.12.2026) und „Neue Farbfläche“ hat ab Werk kein Kürzel. „After Effects“ (Strg+Y legt eine Farbfläche an) und „Premiere Pro“ sind mitgelieferte Vorlagen. Wer Strg+Y selbst einem Befehl gegeben hat, behält das. Wer eine Belegung ändert, arbeitet in einer eigenen Kopie. US-Tasten, die es auf der Tastatur nicht gibt, greifen über ihre Position und werden mit der echten Beschriftung angezeigt.
Ausgabegerät: Der Browser-Kern nennt Tongeräte nur mit Mikrofon-Freigabe. Die App setzt sie unter Windows für ihre eigene Seite, sobald der Bereich „Wiedergabe“ offen ist; aufgenommen wird nichts. macOS und Linux können den Ton nicht umleiten und folgen dem System. Vorschaubilder liegen im Cache-Ordner und halten dessen Größe ein.
Verworfen: Sprachwahl (alle Texte sind fest deutsch); Vorschauqualität, Bereich und Schleife in den Einstellungen (sitzen unter der Vorschau); KI-Profile (DA13); Standard-Übergang (gehört in die Übergangsbibliothek).

**D55 · 2026-12-23 · Releases laufen vollautomatisch: Ein Merge nach `main` genügt. Version aus den Commit-Titeln, Notizen von einem offenen Modell auf dem Actions-Runner, Entwurf und Tag erst nach allen Prüfungen. Ersetzt D08.**
Grund: Der Nutzer will Vollautomatik mit KI-Notizen, ohne eigenen Schlüssel. GitHub Models ist seit dem 30.07.2026 abgeschaltet, Copilot mit `GITHUB_TOKEN` gibt es nur für Organisationen. Gemma 4 (Apache-2.0) läuft auf dem kostenlosen Runner; der Job hat keine Secrets, die Ausgabe muss ein Schema ohne Links erfüllen, sonst greifen feste Regeln. Alle Systeme bauen parallel, weil `latest.json` erst am Ende aus allen Artefakten entsteht. Notizen reisen strukturiert (Deutsch und Englisch) in der App und in `latest.json`, deshalb braucht die App keinen Markdown-Renderer und keine lockerere CSP.
Verworfen: release-please (verlangt Conventional Commits und einen zusätzlichen Pull Request); tauri-action (lädt vor den Prüfungen in einen Entwurf und erzwingt nacheinander laufende Builds); Version durch die KI (Commit-Texte dürfen sie nicht steuern); KI-Dienst mit Schlüssel (der Nutzer gibt keinen).

**D56 · 2026-12-23 · Der Updater installiert nicht während eines Exports und nicht ohne genug freien Speicherplatz; ein Download darf eine Stunde dauern.**
Grund: Unter Windows beendet die Installation die App und damit einen laufenden Export. Bei voller Platte kann der Installer die alte App halb überschreiben. Die bisherige Grenze von 120 Sekunden verhinderte Updates bei weniger als etwa 1 MB/s (AppImage mit 110 MB).
Verworfen: Export abbrechen und neu starten (kostet Stunden Renderzeit).

**D57 · 2026-12-22 · Blenden und Übergänge sind Eigenschaften der Clipkanten (`transitions`, `audio_fades`), der Renderer rechnet sie live. Ein Übergang zwischen zwei Clips entsteht, wenn beide Kanten sich an einem Schnitt berühren und als verbunden markiert sind; gespeichert wird je Seite nur der eigene Anteil. Clipgrenzen, Deckkraft- und Pegel-Keyframes bleiben unberührt. Fehlendes Material wiederholt das Randbild.**
Grund: Trimmen, Verschieben, Teilen, Kopieren und Speichern funktionieren ohne Sonderfälle, und Vorschau und Export teilen denselben Weg (CPU und GPU). Wischen, Unschärfe und Farbblenden nutzen die vorhandenen Effekte. Die Partnerschaft folgt aus Lage und Spur statt aus IDs, deshalb überlebt sie Duplizieren, Einfügen und Unterkompositionen. Der Audiofade-Dialog entfällt, weil Griffe und Einstellungen am Clip dieselbe Funktion für Bild und Ton bieten.
Verworfen: Keyframes und Effekte in den Clip schreiben (überschreibt Nutzerwerte, bricht beim Trimmen); Clips real überlappen (Spuren erlauben keine Überlappung, Entfernen stellt den Schnitt nicht wieder her); eigene Liste von Übergängen an der Komposition (jede Kopieraktion müsste IDs umschreiben).

**D58 · 2026-12-23 · Projekt übergeben: Ein Paket `.l8pack` ist ein unkomprimiertes ZIP64 mit Manifest (Version, Notiz, SHA-256 je Datei), eigenem strengem Leser und ohne neue Abhängigkeit. Annehmen legt immer einen neuen Ordner an; Verweise außerhalb des Pakets werden gekürzt. Schriften gehen nur mit, wenn `fsType` es erlaubt, und liegen im Projektordner (`Schriften`), nicht im System.**
Grund: Unkomprimiert schließt Zip-Bomben aus und kostet kaum Platz, weil Medien schon komprimiert sind; ZIP bleibt ohne l8editor lesbar. Der Leser nimmt nur die eigene Schreibweise an, damit es keine Auslegungslücken gibt. Analyse-Schlüssel (Stabilisieren, Kamera, Roto) hängen am Dateipfad und werden deshalb beim Packen und Annehmen umgeschrieben.
Verworfen: `file.collectFiles` erweitern (liest ganze Dateien in den Speicher, kopiert Pfade mit); Zusammenführen zweier Fassungen (gehört zur späteren Live-Zusammenarbeit); Verschlüsselung und Signatur (erst nötig, wenn gefragt).

**D62 · 2026-12-23 · Live-Zusammenarbeit: Der Einladende ist die einzige Wahrheit. Gäste schicken Befehle aus einer festen Liste, seine Engine führt sie mit Auswahl und Verlauf des jeweiligen Gasts aus und verteilt die geänderten Ebenen. Verbindung direkt im lokalen Netz, ab Werk aus. Beschreibung: [Gemeinsam bearbeiten](../live-collaboration.md).**
Grund: Alle Prüfungen, das Projektformat und das Rückgängig bleiben die der Engine. Verteilt wird das Ergebnis statt des Befehls, deshalb können die Rechner nicht auseinanderlaufen, auch wenn ein Befehl von Einstellungen oder Zufall abhängt. Ebenen liegen in der Engine einzeln hinter `Arc`, der Vergleich kostet daher fast nichts. Jeder Teilnehmer hat beim Gastgeber einen eigenen Verlauf, in den fremde Änderungen eingerechnet werden; so nimmt Rückgängig nur eigene Schritte zurück.
Sicherheit: SPAKE2 und Noise `NNpsk0`, dieselbe Kombination wie in der Rust-Fassung von Magic Wormhole, damit ein kurzer Code reicht. Neue Pakete: `spake2`, `snow` (MIT/Apache-2.0) und `if-addrs` (MIT/BSD-3-Clause) für die Wahl des Netzwerks.
Verworfen: CRDT oder Operational Transformation (ein zweites Projektmodell neben der Engine); Befehle auf jedem Rechner nachspielen (läuft bei der kleinsten Abweichung auseinander); Änderungen beim Gast vorwegnehmen (Zurückspringen bei Ablehnung, im lokalen Netz ohne spürbaren Gewinn); TLS mit Fingerabdruck im Code (31 statt 16 Zeichen); Suche per Rundruf (scheitert an Firewalls und mehreren Netzwerkkarten); Internet über fremde Vermittler (Dienst und laufende Kosten).

**D59 · 2026-12-23 · Animationen und Looks kommen aus einem Katalog in der Engine (168 Einträge) und werden zu normalen Keyframes, Effekten, Masken und Textanimatoren. Ein Klick wendet an, die Einstellungen rechnen den letzten Undo-Schritt neu.**
Grund: Oberfläche, MCP-Zugang, KI-Agent und Führungen nutzen so dieselben Befehle (`motion.presets`, `motion.apply`), und jedes Ergebnis bleibt von Hand bearbeitbar. Vorhandene Keyframes gehen nicht verloren: Bewegung wird addiert oder multipliziert, was nach einer Ausblendung liegt, wird stummgeschaltet. Vorschauen sind fertig gerenderte Bildstreifen, damit das Überfahren der Liste weder Engine noch Wiedergabe bremst.
Verworfen: eigener Animationstyp neben den Keyframes (im Inspector nicht bearbeitbar); Live-Vorschau aus der Engine (belegt die Worker der Wiedergabe); vorhandene Keyframes ersetzen (zerstört Arbeit); Ausdrücke für Schleifen (für Einsteiger nicht bearbeitbar).

**DT01 · 2026-12-23 · 3D-Szenen rechnet der vorhandene CPU-Renderer der Engine („Advanced 3D“), erweitert um Glas, fünf Studiolichter, Materialvorlagen und Kamerafahrten. Three.js und eine Rust-Bibliothek kommen nicht dazu.**
Grund: Vorschau und Export laufen durch denselben Code und liefern dieselben Bildpunkte, auch ohne GPU und ohne Fenster. In einer vergleichbaren Szene in Full HD brauchte Three.js auf einer Intel UHD 770 74 ms zum Rendern und 120 ms zum Übergeben des Bildes, ohne GPU 2.378 ms; GPU- und CPU-Bild wichen voneinander ab. `three-d` 0.18 brauchte 58 bis 80 ms ohne Text, Glas und Tiefenschärfe und startet nur mit OpenGL-Treiber. Die Engine braucht je nach Vorlage 336 bis 662 ms auf der CPU, spielt nach dem Vorrendern mit 30 Bildern pro Sekunde und zeigt beim Ziehen 14 bis 18 Bilder pro Sekunde (Zahlen in [3d.md](../3d.md)). Kosten: keine neue Abhängigkeit, kein zusätzliches Paket im Installer; der Reiter „3D“ lädt erst beim Öffnen.
Folgen: Schattenkarten entstehen auf allen Kernen und überspringen leere Bereiche, das Bild bleibt gleich. Schrift mit überlappenden Konturen (Inter) und Formen werden vor dem Extrudieren vereinigt; eine Form in einer Form mit gleicher Laufrichtung ist dadurch gefüllt wie in 2D statt ausgestanzt. Modelle mit `KHR_materials_transmission` erscheinen jetzt als Glas, auch in vorhandenen Projekten. Szenen mit Glas nehmen nie den GPU-Weg der Engine.
Verworfen: Three.js in der WebView (605 KB, Bildübergabe je Bild, Ergebnis hängt vom Grafiktreiber ab, Export bräuchte ein laufendes Fenster); `three-d` (zweite Szene, Text, Schatten und Tiefenschärfe müssten nachgebaut werden); Reduktion der Dreiecke beim Import (verändert das Modell ungefragt).

**D60 · 2026-12-23 · Datenschutz: `src/features/privacy/lib/connections.ts` ist die eine Liste aller Verbindungen. Sie speist die Übersicht in den Einstellungen; ein Test vergleicht sie mit den Adressen in Rust, Frontend, CSP und Updater sowie mit `privacy.md`. Vor der ersten Nachricht an einen Anbieter zeigt der Chat einmal, was gesendet wird, und sendet vorher nichts.**
Grund: Gemessen am 23.12.2026: WebView2 meldete sich bei jedem Start bei `config.edge.skype.com` und lud nach einer Minute Bausteine von `edge.microsoft.com`. Mit `--disable-background-networking` und `--disable-component-update` (nur `tauri.windows.conf.json`) entstand in 80 Sekunden keine Verbindung nach außen. Codex und Claude Code laufen ohne die Einstellungen des Nutzers, sein Nein zur Nutzungsstatistik galt also nicht; l8editor schaltet sie deshalb selbst ab. Agenten brauchen eine Bestätigung für alles, was nicht zu einer bekannten Projektgruppe von Befehlen gehört (`PROJECT_GROUPS` in `agent_tools.rs`), also auch für neue Gruppen, und für Modell-Downloads; auch wenn die Parameter als Text kommen. Nennt ein Aufruf eine Datei mit vollem Pfad, fragt die App immer. Ausdrücke und `$N`-Verweise in Befehlsketten dürfen keinen Dateipfad liefern, sonst käme eine KI damit an der Rückfrage vorbei; ein Ausdruck, der den LUT-Pfad einer anderen Ebene übernimmt, meldet deshalb einen Fehler. Ollama-Modelle mit der Endung `cloud` gelten nicht mehr als lokal (ergänzt DA24).
Verworfen: alle Adressen im Browser-Kern sperren (bricht Canva-Vorschaubilder hinter Firmen-Proxys); ein Hauptschalter „Offline“ (jede Verbindung außer der Update-Suche beginnt ohnehin mit einem Klick, und die hat einen Schalter).

**D63 · 2026-12-24 · Auf der Summe jeder Komposition sitzt ein fester Begrenzer mit −1 dBFS (`render::audio::MasterMix`), in Vorschau und Export derselbe. Einen Schalter gibt es nicht.**
Grund: Im Nutzertest kam ein Export mit +3,3 dBFS heraus, ohne Warnung. Der Begrenzer schaut 5 ms voraus, senkt beide Kanäle gleich ab und gibt mit 40 dB je Sekunde wieder nach. Ton bis −1 dBFS bleibt bitgleich. Er rechnet je Abschnitt aus dem ungekürzten Mix, deshalb klingt jede Blockgröße gleich. Mit AAC und Opus blieb der Testmix unter 0 dBFS.
Folgen: „Lautheit messen“ und „Lautheit angleichen“ lesen weiter den ungekürzten Mix. Eine Messung über −1 dBFS heißt also, dass der Begrenzer im Export arbeitet.
Verworfen: hartes Abschneiden (verzerrt); nur warnen (der Nutzer müsste selbst nachregeln); Begrenzer als Effekt auf einer Ebene (wirkt nicht auf die Summe).

**D64 · 2026-12-24 · Emojis in Texten zeichnet die Engine mit der Farbschrift des Betriebssystems (`text::emoji`). Eine eigene Emoji-Schrift liegt nicht bei.**
Grund: So sehen Emojis aus wie überall auf dem Gerät, ohne Lizenzfrage und ohne 10 MB mehr Download. Gelesen werden COLR (Windows, neuere Linux-Schriften), sbix (macOS) und CBDT (Linux). Textfarbe, Verlaufsüberlagerung und Fett färben ein Emoji nicht um. Eine Kontur läuft um seinen Umriss herum, damit Untertitel-Looks lesbar bleiben. Zeichen wie ❤ oder ✔ ohne Variantenzeichen bleiben Textzeichen in der Textfarbe.
Folgen: Dasselbe Projekt zeigt auf einem anderen System dessen Emojis. Windows hat keine Länderflaggen und zeigt dort wie überall die zwei Buchstaben. Im extrudierten 3D-Text bleiben Emojis einfarbig. Verschiebt ein Effekt den Text (etwa Wellen), trifft die Ausnahme vom Verlauf nicht mehr genau. Farbig zeichnen nur Schriften des Betriebssystems und mitgelieferte Schriften, erkannt an der Herkunft der Datei; eine Schrift aus einem Projekt zeigt ihre Zeichen einfarbig wie bisher.
Verworfen: Noto Color Emoji beilegen (Größe, anderes Aussehen als im System); Emojis als Bildebene einsetzen (bricht Umbruch, Animation je Zeichen und Karaoke).

**D65 · 2026-12-29 · Spracherkennung mit Wortzeiten läuft ohne Anbieter auf dem Rechner: Whisper in reinem Rust auf `candle` (`crates/speech`, Befehl `speech.transcribe`). Ersetzt D22 und D42 für diesen Weg; der Weg über den eigenen Endpunkt bleibt daneben bestehen.**
Grund: Schneiden nach Text und Untertitel Wort für Wort sollen ohne Schlüssel gehen. `candle` ist durch SAM 2 schon dabei, es kommt keine C++-Abhängigkeit dazu. Modelle (Base 290 MB, Small 967 MB als Standard) liegen nicht bei und laden nur nach Zustimmung, mit fester Version und SHA-256.
Folgen: Gerechnet wird auf der CPU, immer eine Aufnahme nach der anderen, Small braucht dabei rund 1,2 GB Speicher. Musik und Geräusche ohne Sprache ergeben keinen Text. Fertige Abschriften liegen im Medien-Cache.
Verworfen: whisper.cpp (C++); large-v3-turbo als drittes Modell (über 1,6 GB Download und rechnerisch gut 3 GB Speicher).

**D66 · 2026-12-30 · Das KI-Studio ist eine zweite Ansicht neben dem Editor (`/studio`), in der ein Video nur per Chat entsteht. Beide zeigen dasselbe offene Projekt. Ersetzt D18 für diese Ansicht; der KI-Chat im Editor bleibt. Vertrag und Abnahme: `studio.md`.**
Grund: Der Nutzer will Videos so bauen wie Anwendungen in T3 Code. Dafür braucht es Chats je Projekt, eine Warteschlange, Versionen und Platz für das Gespräch, was neben den Editorleisten keinen Raum hat.
Folgen: Es antwortet immer nur eine KI, weil die Engine genau ein Projekt offen hat; Nachrichten an andere Projekte warten. Regeln wie „Erst planen“ und „Selbstständig“ erzwingt Rust, nicht der Prompt. „Selbstständig“ gibt nur das Schreiben im Projektordner frei. Medien bleiben, wo sie liegen, und die KI bekommt nur Nummern.
Verworfen: eigene Engine je Chat (Speicher, doppelte Vorschau); Kopien aller Medien im Projektordner (Platz); den Editor während einer Antwort sperren.

**D67 · 2026-12-30 · Im KI-Studio baut die KI Einstellungen auch als Code: three.js, HTML, CSS und SVG je Bild, mit Federn und Zeitkurven. l8editor rendert sie in einem abgeschotteten Rahmen und setzt das Ergebnis als Video ein. Ergänzt DT01. Beschreibung: [code-scenes.md](code-scenes.md).**
Grund: Videos aus Formen und Text der Engine sahen im Nutzertest billig aus. Sprachmodelle schreiben three.js und HTML sicher, für das eigene 3D der Engine fehlt ihnen das Vorwissen. Die Einwände aus DT01 gelten hier nicht: Vorschau und Export zeigen dasselbe fertig gerechnete Video, der Export braucht kein Fenster, und die Zeit je Bild fällt einmal beim Rendern an.
Folgen: Neue Pakete `three` und `opentype.js` (beide MIT), geladen erst beim ersten Auftrag. Code-Szenen sind in der Timeline ein Video: Änderungen am Inhalt gehen über den Chat, Zeit, Lage und Effekte wie bei jeder Ebene. Das Bild hängt beim Rendern leicht von der Grafikkarte ab, danach nicht mehr.
Sicherheit: Der Code läuft ohne Netz, ohne eigene Herkunft und ohne Zugriff auf Tauri. Deshalb braucht er keine Zustimmung wie ein Skript.
Verworfen: Remotion einbauen (Lizenz nicht frei, braucht Node und Chrome); den Code im Hauptfenster ausführen (Zugriff auf alle Befehle); die Szene erst beim Abspielen rechnen (ruckelt, anderes Bild auf anderem Gerät).

**D68 · 2026-12-30 · Das KI-Studio verwaltet Chats wie T3 Code: mehrere Antworten zugleich, Subagenten als eigene Chats, Skills aus dem Web und nachladbare Schriften. Vertrag: [studio-threads.md](studio-threads.md).**
Grund: Wunsch des Nutzers. Gleichzeitig arbeiten geht, weil die Engine als eigene Instanz ohne Fenster starten kann; jede Instanz hat genau ein Projekt offen, und kein Projekt ist in zwei Instanzen offen. Subagenten dürfen nur ansehen und entwerfen, weil Code-Szenen ohne Projekt entstehen; so gibt es keine Konflikte am selben Video.
Sicherheit: Skills sind Text. Sie laden nur nach Ansicht und Klick, von festen Rechnern, und geben der KI kein Recht, das sie nicht schon hat.
Folgen: „Nur eine Antwort zugleich“ aus D66 gilt nur noch je Projekt. Im Hintergrund wird erst am Ende gespeichert; endet die App vorher, steht die Frage wieder in der Warteschlange. skills.sh lässt seine Suche nur mit Vercel-Anmeldung zu, deshalb gehen dort nur Links und gesucht wird bei GitHub. Schriften kommen von der Download-Liste von Google Fonts, weil sie Lizenz und feste Schnitte ohne Schlüssel mitliefert; sie ist nicht als Schnittstelle beschrieben und kann sich ändern. Neues Rust-Paket `wuff` (MIT) für `.woff2`.
Verworfen: Subagenten, die gleichzeitig dasselbe Projekt ändern (überschreiben sich gegenseitig); Skripte aus Skills ausführen (fremder Code auf dem Rechner des Nutzers); Skills mitliefern (fremde Texte, die veralten).
