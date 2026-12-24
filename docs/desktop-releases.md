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
Fenster öffnen, ein Projekt per Doppelklick öffnen, entfernen. `.ecproj` und
`.l8pack` müssen nach dem Update mit der App verknüpft sein und nach dem
Entfernen nicht mehr. Das deb läuft in Ubuntu 24.04, das rpm in Fedora,
jeweils in einem leeren Container, damit fehlende Abhängigkeiten auffallen.
Das AppImage wird nur gestartet, es verknüpft keine Dateien. Die „ältere
Version“ ist im Release-Lauf der letzte veröffentlichte Release, sonst dieselbe
App ohne Dateitypen, als 0.0.1 verpackt. Den eingebauten Updater prüft
`desktop-updater.yml`, unter Windows und macOS auch mit Doppelklick danach.

Die Skripte `scripts/test-windows-installer.ps1`, `scripts/test-macos-app.sh`
und `scripts/test-linux-packages.sh` laufen nur in GitHub Actions, damit sie
keine vorhandene Installation überschreiben.

Der Job „Release build without secrets“ baut zusätzlich ein Release-Paket ohne
Updater-Schlüssel. Er läuft in einem leeren Ubuntu-Container nur mit den Paketen
aus dem README. So bleibt der Eigenbau nachvollziehbar lauffähig.

### Bausteine

`desktop-checks.yml` und `desktop-build.yml` sind per `workflow_call`
wiederverwendbar. `desktop-build.yml` nimmt `profile` (`debug` oder `release`),
`config`, `version`, `artifact-prefix`, `retention-days`, `notes-artifact` und
`signed`. Actions sind auf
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

1. Pull Request von `development` nach `main` mergen. Mehr ist nicht nötig.
2. Etwa 60 bis 90 Minuten warten.
   [Desktop release](https://github.com/Leon-Achteresch/l8editor/actions/workflows/desktop-release.yml)
   wählt die Version, schreibt die Notizen, baut, signiert, testet und
   veröffentlicht.
3. Ist der Lauf rot: im Lauf **Re-run failed jobs** wählen. Das ist immer
   gefahrlos. Scheitert ein Schritt vor „Publish“, ist nichts veröffentlicht.
4. Ist der Lauf grün: Installer, Notizen und Prüfsummen liegen unter
   [Releases](https://github.com/Leon-Achteresch/l8editor/releases). Installierte
   Apps aktualisieren sich selbst.

Probelauf ohne Veröffentlichung: **Actions** → **Desktop release** → **Run
workflow** → Branch `development`. Nur auf `main` wird veröffentlicht, jeder
andere Branch endet nach der Prüfung. Der Knopf erscheint, sobald der Workflow
in dieser Fassung auf `main` liegt.

### Was der Lauf macht

| Schritt | Inhalt |
| --- | --- |
| Pick the version | Liest die Commits seit dem letzten Release. Erreicht keiner die App, endet der Lauf grün ohne Release. |
| Write the release notes | Deutsch und Englisch, geordnet nach Neu, Verbessert, Behoben. |
| checks | Typen, Tests, Frontend-Build, Rust-Tests. |
| updater | Installierte App über den eingebauten Updater aktualisieren, auch mit Fehlern (siehe unten). |
| build | Installer bauen, signieren, auf jedem System installieren, starten, aktualisieren, entfernen. |
| Verify the complete release | Vollständigkeit, Prüfsummen und jede Update-Signatur prüfen, Veröffentlichung proben. |
| Publish | Entwurf anlegen, hochladen, Prüfsummen vergleichen, freigeben. Erst hier entsteht der Tag. |
| Record the release | Version, Notizen und Paket-Manifeste auf `development` eintragen, Paketkanäle testen. |

### Version

Die Version ergibt sich aus den Commit-Titeln. Gezählt werden nur Commits, die
Dateien der App ändern, nicht Doku, Tests oder CI.

| Commit | Version |
| --- | --- |
| `feat!: …` oder Fußzeile `BREAKING CHANGE: …` | 2.0.0 |
| beginnt mit `Add`, `Connect`, `Introduce`, `Support`, … oder `feat:` | 1.6.0 |
| alles andere, außer `docs:`, `test:`, `ci:` und `style:` | 1.5.1 |

Eine höhere Version in `package.json` gewinnt. Vergebene Tags und Releases
werden übersprungen. Die Fußzeile `Release-Notes: none` nimmt einen Commit aus.
Im Build steht die Version in Frontend, Tauri und Rust; ins Repository kommt sie
erst nach der Veröffentlichung.

### Release-Notes

Ein offenes Sprachmodell (Gemma 4, Apache-2.0) läuft direkt auf dem
Actions-Runner. Es braucht keinen Schlüssel und kein Konto; Laufzeit und Modell
sind in `scripts/start-notes-model.sh` mit SHA-256 festgelegt. GitHub Models
gibt es seit dem 30.07.2026 nicht mehr.

Das Modell sieht nur Commits und PR-Titel. Der Job hat weder Secrets noch
Schreibrechte. Übernommen wird nur, was `release-notes-schema.ts` erfüllt: kurze
Sätze ohne Links, Auszeichnung oder versteckte Zeichen, jeder mit einem
vorhandenen Commit. Antwortet das Modell nicht oder falsch, entstehen die
Notizen aus den Commit-Titeln.

Sicherheitskorrekturen erreichen das Modell nicht. Für sie steht immer derselbe
allgemeine Satz „Sicherheit verbessert: …“ in den Notizen. Erkannt werden sie an
Wörtern im Titel (`SECURITY` in `release-changes.mjs`), an `security:` oder an
der Fußzeile `Release-Notes: security`.

Eigener Text statt Modell: Vor dem Merge in
`src/features/release-notes/release-notes.json` einen Eintrag mit der kommenden
Version anlegen. Der Release übernimmt ihn wörtlich und setzt nur das Datum.
Passt die Version nicht, bricht der erste Schritt ab.

Die Notizen der letzten 20 Versionen liegen in der App, in `latest.json` und als
`release-notes.json` am Release. Die App zeigt nach einem Update einmal „Was ist
neu“ mit allen übersprungenen Versionen, vor dem Update die kommenden. Alles
steht jederzeit in den Einstellungen bei den Updates, auch ohne Netz.

### Fehlende Runner

Teilt GitHub einem Job keine Maschine zu („not acquired by Runner“), startet
`retry-unassigned-jobs.yml` nur diese Jobs neu: alle fünf Minuten, höchstens
achtmal. Bei einem echten Fehler oder einem neueren Commit greift das nicht.
Kommen zwei Merges kurz hintereinander, wartet der zweite Lauf auf den ersten.

### Updates in der App

Die App fragt
`https://github.com/Leon-Achteresch/l8editor/releases/latest/download/latest.json`
ab: beim Start, alle vier Stunden im Vordergrund, bei Rückkehr der
Netzwerkverbindung und auf Anforderung. Es ist keine Anmeldung nötig. Tauri
akzeptiert nur neuere Versionen mit gültiger Signatur.

Die App lädt und installiert Updates automatisch. Läuft ein Export, wartet die
Installation bis zu dessen Ende. Bei ungespeicherten Änderungen fragt sie
vorher nach. Reicht der freie Speicherplatz nicht, bleibt die alte Version
unverändert, und die App nennt die fehlende Menge. Unter Windows beendet der
Installer die App. Auf macOS und Linux kann der anschließende Neustart
aufgeschoben werden. Apps bis einschließlich 1.3.0 kennen den neuen
Update-Endpunkt nicht; dort einmal den aktuellen Installer verwenden.

`desktop-updater.yml` prüft das auf macOS, Linux (AppImage) und Windows: Eine
Testversion mit Wegwerf-Schlüssel und lokalem Update-Server wird von 0.0.1 auf
0.0.2 aktualisiert. Ohne Netz, mit kaputter Signatur, bei abgebrochenem
Download, voller Platte und ungespeichertem Projekt muss die alte Version
weiterlaufen. Nicht geprüft sind Updates von MSI, deb und rpm, weil sie nach
Administratorrechten fragen.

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
Andernfalls wird ad-hoc signiert.

Für signierte Windows-Installer `WINDOWS_CERTIFICATE` (PFX als Base64) und
`WINDOWS_CERTIFICATE_PASSWORD` hinterlegen. Ohne Zertifikat zeigt Windows eine
SmartScreen-Abfrage. Vorhandene Zertifikate nutzt der nächste Release von selbst;
eine fehlende oder ungültige Signatur stoppt ihn dann.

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
gegen die installierte App jeder Plattform aus.

[Tauri Updater](https://v2.tauri.app/plugin/updater/) ·
[GitHub Actions-Artefakte](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
