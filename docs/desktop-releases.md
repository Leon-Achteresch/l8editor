# Desktop-Builds und Releases

Das Repository [Leon-Achteresch/l8editor](https://github.com/Leon-Achteresch/l8editor)
enthält beide Build-Workflows. Die App läuft lokal, ohne Konto und ohne
Backend. Updates kommen direkt aus den öffentlichen GitHub Releases.

## Development

Jeder Push auf `development` startet
[Desktop development](https://github.com/Leon-Achteresch/l8editor/actions/workflows/desktop-development.yml).
Der Workflow lässt sich auch manuell für jeden Branch starten. Prüfungen und
Bau laufen parallel, ohne Secrets. Ein laufender Lauf wird durch neue
Pushes nicht abgebrochen: Es wartet immer nur der neueste Commit, ältere
wartende Läufe entfallen. Die Actions-Artefakte bleiben 14 Tage und
enthalten je System eine Datei `SHA256SUMS-<System>`.

| Artefakt | Inhalt |
| --- | --- |
| `l8editor-development-windows-x64` | `*-setup.exe` (NSIS) und `*.msi` |
| `l8editor-development-macos-arm64`, `-macos-x64` | `*.dmg`, ad-hoc signiert |
| `l8editor-development-linux-x64` | `*.AppImage`, `*.deb`, `*.rpm` |

Vor dem Hochladen durchläuft jedes Paket denselben Test: ältere Version
installieren, auf die neue aktualisieren, Version prüfen, `--mcp` ansprechen,
Fenster öffnen, entfernen. Das deb läuft in Ubuntu 24.04, das rpm in Fedora,
jeweils in einem leeren Container, damit fehlende Abhängigkeiten auffallen.
Das AppImage wird nur gestartet. Die „ältere Version“ ist dieselbe App, als
0.0.1 verpackt. Das Update über den eingebauten Updater ist damit nicht geprüft.

Die Skripte `scripts/test-windows-installer.ps1`, `scripts/test-macos-app.sh`
und `scripts/test-linux-packages.sh` laufen nur in GitHub Actions, damit sie
keine vorhandene Installation überschreiben.

Der Job „Release build without secrets“ baut zusätzlich ein Release-Paket ohne
Updater-Schlüssel. Er läuft in einem leeren Ubuntu-Container nur mit den Paketen
aus dem README. So bleibt der Eigenbau nachvollziehbar lauffähig.

### Bausteine

`desktop-checks.yml` und `desktop-build.yml` sind per `workflow_call`
wiederverwendbar. `desktop-build.yml` nimmt `profile` (`debug` oder `release`),
`config`, `version`, `artifact-prefix` und `retention-days`. Actions sind auf
Commit-Hashes festgelegt, Dependabot schlägt neue monatlich vor. Bun steht in
`package.json` (`packageManager`), Rust in `rust-toolchain.toml`.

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

Ein Release-Build ohne Secrets geht mit `bun run tauri build`. Er enthält keinen
Updater. Ist eine Updater-Konfiguration vorhanden, aber unvollständig, bricht
der Bau ab.

Die Bundles liegen unter `src-tauri/target`.

## Stabiler Release

1. Den geprüften Stand von `development` per Pull Request nach `main` übernehmen.
   CI prüft Typen, Tests, Frontend-Build und alle Installer.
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
   Installer, `latest.json` und `SHA256SUMS` sind damit öffentlich abrufbar.
5. Paket-Manifeste mit `bun scripts/update-packaging.mjs` auf den neuen Release
   setzen, siehe [Paketkanäle](../packaging/README.md).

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
