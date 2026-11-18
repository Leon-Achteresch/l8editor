# Desktop-Builds und private Releases

Das Repository [Leon-Achteresch/l8editor](https://github.com/Leon-Achteresch/l8editor)
enthält beide Build-Workflows. Projekte werden lokal bearbeitet und gespeichert.
Canva stellt erst beim Öffnen eine eigene Backend-Verbindung her.

## Development

Jeder Push auf `development` startet
[Desktop development](https://github.com/Leon-Achteresch/l8editor/actions/workflows/desktop-development.yml).
Sobald der Workflow auf dem Default-Branch liegt, lässt er sich auch manuell
für `development` starten. Nach Frontend- und nativen Tests veröffentlicht er
14 Tage lang zugriffsbeschränkte Actions-Artefakte für den geprüften Commit.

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

Die Bundles liegen unter `src-tauri/target`. Für Canva kann der Build
`VITE_CONVEX_URL` aus der Repository-Konfiguration übernehmen.

## Stabiler Release

1. Den geprüften Stand von `development` per Pull Request nach `main` übernehmen.
   CI prüft Typen, Tests, Frontend-Build und den Windows-Installer.
2. Jeder Push auf `main` startet
   [Desktop release](https://github.com/Leon-Achteresch/l8editor/actions/workflows/desktop-release.yml).
   Aus Quellversion und bestehenden Releases wird eine freie Patch-Version
   ermittelt. Der Workflow legt einen privaten Entwurf für den exakten Commit
   an und setzt die Version für Frontend und Rust im Build. Nach einem
   fehlgeschlagenen Lauf denselben Run mit **Re-run all jobs** wiederholen.
3. macOS ARM und Intel, Windows x64 und Linux x64 werden gebaut. CI prüft
   Installer, Update-Manifest und die Tauri-Signatur jedes Update-Pakets.
4. Der Verify-Job prüft die Convex-Freigabeliste, deployt den geprüften
   Backend-Stand und prüft dessen Health-Endpunkt. Danach veröffentlicht er
   die signierten Update-Pakete in Convex Storage und gibt den GitHub-Release
   frei. Erstinstaller kommen aus den privaten
   [GitHub Releases](https://github.com/Leon-Achteresch/l8editor/releases).

### Updates in der App

Beim ersten Start lässt sich der Editor sofort verwenden. Wer Updates
erhalten soll, meldet sich einmal unter **App & Updates** mit einer
freigegebenen E-Mail-Adresse an. Die App speichert die Sitzung im sicheren
Betriebssystemspeicher. Canva verwendet weiterhin seine eigene Verbindung.

Der Updater prüft beim Start, alle vier Stunden im Vordergrund, bei Rückkehr
der Netzwerkverbindung und auf Anforderung. Convex gibt den Update-Link an
berechtigte Sitzungen aus. Der Empfänger kann den Storage-Link weitergeben,
solange das Paket gespeichert ist. Tauri akzeptiert nur neuere Versionen mit
gültiger Signatur.

Die App lädt und installiert Updates automatisch. Bei ungespeicherten
Änderungen fragt sie vor der Installation nach. Unter Windows beendet der
Installer die App. Auf macOS und Linux kann der anschließende Neustart
aufgeschoben werden. Für Apps aus dem lokalen 1.3.0-Build erfolgt die Umstellung
einmal über einen vollständigen Release-Installer.

### Einrichtung

| Ort | Wert | Verwendung |
| --- | --- | --- |
| GitHub Actions-Variable | `VITE_CONVEX_URL` | HTTPS-Adresse des produktiven Convex-Deployments |
| GitHub Actions-Variable | `VITE_APPWRITE_ENDPOINT`, `VITE_APPWRITE_PROJECT_ID` | E-Mail-Anmeldung für Updates |
| GitHub Actions-Variable | `TAURI_UPDATER_PUBLIC_KEY` | Öffentlicher Updater-Schlüssel der installierten Apps |
| GitHub Actions-Secret | `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Signiert Update-Pakete |
| GitHub Actions-Secret | `CONVEX_DEPLOY_KEY` | Deploy, Health-Check und Paketveröffentlichung |
| Convex-Servervariable | `ALLOWED_EMAILS` oder `ALLOWED_EMAIL_DOMAINS` | Kommagetrennte Freigabeliste für verifizierte E-Mail-Adressen |

Die Token-Konfiguration für Updates steht in [authentication.md](authentication.md).
Signierschlüssel und Deployment-Keys bleiben serverseitig. Folgeversionen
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

Für die Erstabnahme zwei signierte Versionen nacheinander bereitstellen.
Die ältere Version auf den Zielsystemen installieren, mit einer freigegebenen
E-Mail anmelden und Update, Projekt-Speicherschutz und Neustart prüfen.

[Tauri Updater](https://v2.tauri.app/plugin/updater/) ·
[GitHub Actions-Artefakte](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
