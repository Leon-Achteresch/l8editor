# Automatischer Desktop-Release: Prüfung vom 04.11.2026

Ein Push auf `main` startet den Release. Der Workflow prüft die Konfiguration,
führt die Tests aus, bindet Tag und Entwurf an den geprüften Commit, baut die vier
Plattformen und veröffentlicht erst nach vollständiger Artefaktprüfung.
Veröffentlichte Versionen und Tags anderer Commits werden nicht überschrieben.
Wiederholungen dürfen ausschließlich den Entwurf desselben Commits verwenden.

## Erfolgreich ausgeführt

- `bun run typecheck`
- `bun run test --maxWorkers=2`: 909 Tests in 175 Dateien; dieser Gesamtlauf
  begann vor dem Hinzufügen der neuen Release-Tests.
- `bun run test scripts/lib --maxWorkers=2`: anschließend 33 Tests in fünf
  Dateien, einschließlich 19 neuer Release-Tests.
- `bun run build`: erfolgreich; bestehende Warnung zu einem großen JS-Chunk.
- `cargo check --manifest-path src-tauri/Cargo.toml --locked`
- `cargo test --manifest-path src-tauri/Cargo.toml --lib --locked`:
  58 bestanden, fünf manuelle Benchmarks ignoriert.
- `actionlint .github/workflows/desktop-release.yml`
- Preflight-CLI ohne Secrets: fehlende Signierkonfiguration verhindert den Lauf.
- `git diff --check`

Die Release-Tests prüfen neue Tags/Entwürfe am korrekten Commit, Wiederholungen,
geschützte veröffentlichte Releases, abweichende und annotierte Tags,
GitHub-Fehler, fehlende Apple-Secrets sowie unvollständige oder fremde
Manifest-Artefakte und fehlende Signaturen.

## Grenzen

Das private Repository ist erreichbar. Zum Prüfzeitpunkt liefern
`gh variable list` und `gh secret list` keine Actions-Variablen oder Secrets.
Die in [desktop-releases.md](desktop-releases.md) beschriebene Einrichtung ist
somit vor dem ersten automatischen Release noch erforderlich.

Kein Push und keine Veröffentlichung wurden vorgenommen. Signierte Installer,
Notarisierung, Erstinstallation, Produktionsanmeldung und ein echtes Update
zwischen zwei Versionen wurden nicht ausgeführt. Windows und Linux wurden hier
nicht praktisch geprüft. Der Workflow enthält dafür Builds und native Tests;
diese wurden noch nicht auf GitHub ausgeführt. Convex wird separat bereitgestellt.

Die Prüfungen liefen auf dem gesamten Arbeitsstand einschließlich bereits
vorhandener Editor-Änderungen. Diese Änderungen gehören nicht zum Release-Commit.
Es wurden keine UI-Dateien geändert; eine neue visuelle Prüfung war daher für
diese Änderung nicht erforderlich.
