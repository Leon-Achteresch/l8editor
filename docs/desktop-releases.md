# Desktop-Builds und Releases

Das Repository [Leon-Achteresch/l8editor](https://github.com/Leon-Achteresch/l8editor)
enthält beide Build-Workflows. Die App läuft lokal, ohne Konto und ohne
Backend. Updates kommen direkt aus den öffentlichen GitHub Releases.

## Development

Jeder Push auf `development` startet
[Desktop development](https://github.com/Leon-Achteresch/l8editor/actions/workflows/desktop-development.yml).
Sobald der Workflow auf dem Default-Branch liegt, lässt er sich auch manuell
für `development` starten. Nach Frontend- und nativen Tests veröffentlicht er
14 Tage lang Actions-Artefakte für den geprüften Commit.

- **macOS Apple Silicon** · ZIP entpacken und `l8editor Development.app` öffnen.
  Die App ist ad-hoc signiert.
- **Windows x64** · Die `*-setup.exe` installiert die App und bei Bedarf
  Microsoft Edge WebView2. Mit installiertem WebView2 lässt sich auch die
  `l8editor-development.exe` direkt starten. CI testet Installation, App-Start
  und Deinstallation des Installers auf Windows.

`com.leon.l8editor.development` ist die Kennung der Development-App. Sie kann
parallel zur stabilen App installiert werden. Für den nächsten Development-
Stand den Installer oder die App aus dem aktuellen Workflow-Lauf verwenden.

Lokaler Build ab dem gewünschten Commit mit installiertem Bun und Rust:

```sh
# macOS
APPLE_SIGNING_IDENTITY=- bun run tauri build --ci --debug --bundles app \
  --config src-tauri/tauri.development.conf.json -- --locked

# Windows
bun run tauri build --ci --debug --bundles nsis --target x86_64-pc-windows-msvc \
  --config src-tauri/tauri.development.conf.json -- --locked
```

Die Bundles liegen unter `src-tauri/target`.

## Stabiler Release

1. Den geprüften Stand von `development` per Pull Request nach `main` übernehmen.
   CI prüft Typen, Tests, Frontend-Build und den Windows-Installer.
2. Jeder Push auf `main` startet
   [Desktop release](https://github.com/Leon-Achteresch/l8editor/actions/workflows/desktop-release.yml).
   Aus Quellversion und bestehenden Releases wird eine freie Patch-Version
   ermittelt. Der Workflow legt einen Entwurf für den exakten Commit
   an und setzt die Version für Frontend und Rust im Build. Nach einem
   fehlgeschlagenen Lauf denselben Run mit **Re-run all jobs** wiederholen.
3. macOS ARM und Intel, Windows x64 und Linux x64 werden gebaut. CI prüft
   Installer, Update-Manifest und die Tauri-Signatur jedes Update-Pakets.
4. Der Verify-Job gibt den geprüften Entwurf als neuesten
   [GitHub Release](https://github.com/Leon-Achteresch/l8editor/releases) frei.
   Installer und `latest.json` sind damit öffentlich abrufbar.

### Updates in der App

Die App fragt
`https://github.com/Leon-Achteresch/l8editor/releases/latest/download/latest.json`
ab: beim Start, alle vier Stunden im Vordergrund, bei Rückkehr der
Netzwerkverbindung und auf Anforderung. Es ist keine Anmeldung nötig. Tauri
akzeptiert nur neuere Versionen mit gültiger Signatur.

Die App lädt und installiert Updates automatisch. Bei ungespeicherten
Änderungen fragt sie vor der Installation nach. Unter Windows beendet der
Installer die App. Auf macOS und Linux kann der anschließende Neustart
aufgeschoben werden. Apps bis einschließlich 1.3.0 kennen den neuen
Update-Endpunkt nicht; dort einmal den aktuellen Installer verwenden.

### Einrichtung

| Ort | Wert | Verwendung |
| --- | --- | --- |
| GitHub Actions-Variable | `TAURI_UPDATER_PUBLIC_KEY` | Öffentlicher Updater-Schlüssel der installierten Apps |
| GitHub Actions-Secret | `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Signiert Update-Pakete |

Der private Signierschlüssel bleibt ein Actions-Secret. Folgeversionen
verwenden den Updater-Schlüssel, dem die installierte App bereits vertraut.

Für signierte und notarisierte macOS-Releases alle sechs Apple-Secrets
hinterlegen (`APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`,
`APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`).
Andernfalls wird ad-hoc signiert. Windows-Installer können eine
SmartScreen-Abfrage anzeigen. Eine Authenticode-Signierung ist derzeit
nicht eingerichtet.

`bun run desktop:build` erstellt mit den Release-Variablen einen lokalen
signierten Build. Die generierte Datei `src-tauri/tauri.release.conf.json`
enthält nur den öffentlichen Schlüssel und den Update-Endpunkt.

### Erstabnahme

Für die Erstabnahme zwei signierte Versionen nacheinander bereitstellen und
das Protokoll in [`docs/product/acceptance.md`](product/acceptance.md) je
Plattform abarbeiten. Was ohne Oberfläche geht, prüft
`bun scripts/acceptance-smoke.mjs <Binärdatei> [Version]`: `--version` muss die
Release-Version melden, `--mcp` auf `initialize` antworten oder bei
ausgeschaltetem MCP mit dem Fehler −32002. Beide Workflows führen das Skript
gegen das gebaute Artefakt jeder Plattform aus.

[Tauri Updater](https://v2.tauri.app/plugin/updater/) ·
[GitHub Actions-Artefakte](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
