# Erstabnahme

Abnahme eines stabilen Releases auf macOS ARM, macOS Intel und Windows x64.
Je Plattform werden alle Schritte unten abgearbeitet und das Ergebnis in die
Tabelle der Plattform eingetragen. Die Abnahme belegt das letzte Go-live-Gate
in `docs/product/roadmap.md`; jeder Schritt nennt zusätzlich das Gate, das er
belegt.

Voraussetzungen: zwei signierte Releases nacheinander (1.4.1 und die zu
prüfende Version, siehe `docs/desktop-releases.md`), ein Anthropic-API-Key,
Ollama oder LM Studio mit einem Modell, das Werkzeuge aufrufen kann (z. B.
`qwen3:8b`), Claude Code und für die Schritte 9–11 der Testmodus des
Zahlungsanbieters (B3, B4). Ohne B3 und B4 werden diese Schritte als
„wartet“ eingetragen.

## Gates

| Gate | Go-live-Punkt in der Roadmap |
| --- | --- |
| Agent | Agent bearbeitet ein Projekt mit Anthropic und einem lokalen Modell |
| MCP | Claude Desktop und Claude Code steuern die laufende App |
| Geheimnisse | API-Schlüssel und Lizenz im OS-Schlüsselbund, CSP gesetzt |
| Lizenz | Lizenzprüfung offline, Testphase und Kaufweg |
| Signatur | Builds signiert, Update von der Vorversion |
| Abnahme | Erstabnahme auf drei Plattformen dokumentiert |

## Schritte

| Nr. | Schritt | Erwartet | Gate |
| --- | --- | --- | --- |
| 1 | Version 1.4.1 installieren und starten. | App startet ohne Warnung des Betriebssystems. | Signatur |
| 2 | Signatur der installierten App prüfen (Befehle je Plattform unten). | Gültige Developer-ID-Signatur mit Notarisierung bzw. gültige Authenticode-Signatur. | Signatur |
| 3 | Unter Einstellungen → App & Updates auf die zu prüfende Version aktualisieren, mit einem ungespeicherten Projekt offen. | Nachfrage vor der Installation; nach dem Neustart neue Version, Projekt unverändert. | Signatur |
| 4 | `bun scripts/acceptance-smoke.mjs <Binärdatei> <Version>` im Repository ausführen. | Zwei Zeilen `ok`: Version stimmt, `--mcp` antwortet mit −32002 oder auf `initialize`. | MCP |
| 5 | Projekt mit Video, Text und Audio öffnen, ändern, speichern, als MP4 exportieren. | Export spielt in einem fremden Player mit Bild und Ton ab. | Abnahme |
| 6 | Im KI-Chat Anbieter Anthropic wählen, Key speichern, „Lege eine Textebene mit dem Text Hallo an“ senden, danach „Rückgängig“. | Ebene erscheint; ein Rückgängig entfernt die ganze Antwort. Key liegt im Schlüsselbund unter `com.leon.l8editor.ai`, nicht in Dateien der App. | Agent, Geheimnisse |
| 6a | Schritt 6 ohne Key mit „ChatGPT (über Codex)“ und „Claude (über Claude Code)“ wiederholen; danach die App neu starten und das Projekt öffnen. | Wie Schritt 6, ohne Schlüsselabfrage. Fehlt die CLI oder die Anmeldung, nennt der Chat den nächsten Schritt. Nach dem Neustart steht der Verlauf wieder da, ohne „Rückgängig“. | Agent |
| 7 | Schritt 6 mit Ollama oder LM Studio wiederholen, Modell `qwen3:8b` (`ollama pull qwen3:8b`); danach kurz ein Modell ohne Werkzeuge wählen, etwa `gemma2:2b`. | Wie Schritt 6, kein Aufruf ins Internet. Bei `gemma2:2b` erscheint „Dieses Modell kann keine Werkzeuge aufrufen.“ und Senden ist gesperrt. | Agent |
| 8 | Einstellungen → MCP einschalten, bei Claude Code „Eintragen“ wählen, in Claude Code `get_project` aufrufen lassen; danach MCP ausschalten und erneut aufrufen. | Eingeschaltet: Projektname des offenen Projekts. Ausgeschaltet: Fehler −32002 mit Hinweis auf die Einstellungen. | MCP |
| 9 | Lizenzschlüssel aus dem Testmodus eingeben, App ohne Netzwerk neu starten. | Pro bleibt offline aktiv; Lizenz liegt im Schlüsselbund unter `com.leon.l8editor.license`. | Lizenz, Geheimnisse |
| 10 | Ohne Lizenz die Testphase ablaufen lassen (Eintrag `trial-started` im Schlüsselbund um 15 Tage zurückdatieren). | App meldet das Ende der Testphase; freie Funktionen bleiben nutzbar. | Lizenz |
| 11 | Nach Schritt 10 eine Pro-Funktion aufrufen. | Pro-Schranke mit Kaufweg; Kauf im Testmodus schaltet Pro frei. | Lizenz |

Die CSP prüft `bun run build` vor jedem Build (`scripts/production-check.mjs`);
dafür gibt es keinen manuellen Schritt.

## macOS ARM

Binärdatei: `/Applications/l8editor.app/Contents/MacOS/l8editor`

```sh
codesign --verify --deep --strict --verbose=2 /Applications/l8editor.app
spctl --assess --type execute --verbose /Applications/l8editor.app
xcrun stapler validate /Applications/l8editor.app
```

| Nr. | Ergebnis | Datum | Notiz |
| --- | --- | --- | --- |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |
| 7 | | | |
| 8 | | | |
| 9 | | | |
| 10 | | | |
| 11 | | | |

## macOS Intel

Wie macOS ARM, mit dem Intel-Installer auf einem Intel-Mac. Prüfen, dass
`file /Applications/l8editor.app/Contents/MacOS/l8editor` `x86_64` meldet.

| Nr. | Ergebnis | Datum | Notiz |
| --- | --- | --- | --- |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |
| 7 | | | |
| 8 | | | |
| 9 | | | |
| 10 | | | |
| 11 | | | |

## Windows x64

Binärdatei: `%LOCALAPPDATA%\l8editor\l8editor.exe` (NSIS-Standardpfad).
Schritt 4 und 8 prüfen `--mcp` mit umgeleitetem stdio der Release-Binärdatei,
die ohne Konsole läuft (offen aus A7).

```powershell
Get-AuthenticodeSignature "$env:LOCALAPPDATA\l8editor\l8editor.exe" | Format-List Status, SignerCertificate
```

| Nr. | Ergebnis | Datum | Notiz |
| --- | --- | --- | --- |
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |
| 7 | | | |
| 8 | | | |
| 9 | | | |
| 10 | | | |
| 11 | | | |

## Automatisch in CI

`desktop-release.yml` führt Schritt 4 nach jedem Build gegen das gebaute
Artefakt aus: auf macOS gegen die Binärdatei im `.app`-Bundle, unter Windows
gegen die per Installer installierte `.exe` (`scripts/test-windows-installer.ps1`),
unter Linux gegen die Release-Binärdatei. `desktop-development.yml` prüft
zusätzlich jedes Paket nach der Installation, siehe
[Desktop-Builds und Releases](../desktop-releases.md#development).
