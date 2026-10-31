# Desktop, private Releases und Convex

Privates Repository: [Leon-Achteresch/l8editor](https://github.com/Leon-Achteresch/l8editor).

## Verhalten

- Convex ist erforderlich. Ohne gültige `VITE_CONVEX_URL` erscheint ein
  Konfigurationsfehler. Eine globale Health-Subscription bleibt unabhängig
  von der Route aktiv; Convex verbindet seinen WebSocket automatisch neu.
  Bei Netzwerkausfällen bleiben lokale Projekte bearbeitbar. Eine dauerhafte
  Online-Verbindung lässt sich technisch nicht garantieren.
- Produktionsbuilds benötigen Clerk-Anmeldung. In der Entwicklung ist sie
  optional (`VITE_REQUIRE_AUTH=true`). Integrierte Clerk-Convex-Tokens und
  ältere `convex`-JWT-Templates werden unterstützt.
- Update-Prüfung: beim Start, alle vier Stunden im Vordergrund, bei Rückkehr
  der Netzwerkverbindung und auf Anforderung. Im Browser und in unkonfigurierten
  Entwicklungsbuilds ist der native Updater deaktiviert.
- Download, Installation und Neustart erfolgen auf Anforderung. Tauri prüft
  die Signatur. Vor der Installation muss ein verändertes Projekt gespeichert
  werden; Abbrechen und Speicherfehler verhindern sie. Unter Windows beendet
  der Installer die App bereits bei der Installation. Unter macOS/Linux kann
  der anschließende Neustart aufgeschoben werden.
- Native Dateidialoge, Mehrfachimport, Drag-and-drop, Fensterzustand,
  Einzelinstanz und natives Menü sind integriert. Projektwechsel und Beenden
  fragen bei ungespeicherten Änderungen nach. Die Sicherheitsabfrage liest
  den Engine-Zustand auch außerhalb der Editor-Route.

„App & Updates“ ist im Projektmenü und im nativen App-Menü erreichbar.

## Private Verteilung

Quellcode und GitHub Releases bleiben **privat**. Die App enthält weder
GitHub-Token noch private Signierschlüssel.

1. Tauri fragt Convex mit einem frischen Clerk-JWT ab.
2. Convex prüft die Identität und liest das private Repository über die GitHub API.
3. Convex validiert Manifest, Plattform, Release-Tag, Signatur und Artefakt.
4. Ein zweiter authentifizierter Endpunkt ermittelt eine kurzlebige GitHub-
   Download-URL. Das Installationspaket wird direkt von GitHub geladen.

Nur veröffentlichte stabile Releases werden angeboten. Downloads bleiben an
die ursprünglich angebotene Version gebunden. Tauri verhindert Downgrades.
Berechtigt sind alle durch die Clerk-Instanz authentifizierten Nutzer; für
einen geschlossenen Nutzerkreis die Registrierung dort entsprechend einschränken.

## Einmalige Einrichtung

1. Privates GitHub-Repository anlegen und als Git-Remote verbinden.
   `.env.local`, Tokens und private Schlüssel niemals einchecken.
2. Convex-Produktionsdeployment und Clerk für die produktiven App-Ursprünge
   konfigurieren. `CLERK_JWT_ISSUER_DOMAIN` gehört auf den Convex-Server.
   Funktionen mit `bunx convex deploy` bereitstellen.
3. Im Convex-Produktionsdeployment setzen:

   | Servervariable | Inhalt |
   | --- | --- |
   | `DESKTOP_GITHUB_REPOSITORY` | `owner/private-repository` |
   | `DESKTOP_GITHUB_TOKEN` | Fine-grained Token mit Contents-Leserecht für dieses Repository |

   Secrets über das Convex-Dashboard oder eine geschützte Eingabe setzen.

4. Einmalig ein Updater-Schlüsselpaar außerhalb des Repositories erzeugen:

   ```sh
   bun run tauri signer generate -w /sicherer/pfad/l8editor-updater.key
   ```

   Privaten Schlüssel und Passwort sicher sichern. Der öffentliche Schlüssel
   ist der Inhalt der `.pub`-Datei. Folgeversionen müssen zum öffentlichen
   Schlüssel der bereits installierten Apps passen.

5. Im privaten GitHub-Repository konfigurieren:

   | Actions-Variable | Inhalt |
   | --- | --- |
   | `VITE_CONVEX_URL` | HTTPS-URL des produktiven Cloud-Deployments; regionale Domains werden unterstützt |
   | `VITE_CLERK_PUBLISHABLE_KEY` | Zugehöriger öffentlicher Clerk-Key |
   | `TAURI_UPDATER_PUBLIC_KEY` | Öffentlicher Tauri-Updater-Key |

   | Actions-Secret | Inhalt |
   | --- | --- |
   | `TAURI_SIGNING_PRIVATE_KEY` | Inhalt des privaten Updater-Keys |
   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Passwort des privaten Keys |
   | `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` | macOS Developer-ID-Signierung |
   | `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | Apple-Notarisierung mit app-spezifischem Passwort |

   Updater-Signaturen und Betriebssystem-Code-Signierung sind unterschiedliche
   Verfahren. Für eine reibungslose Gatekeeper-Installation sind macOS-
   Developer-ID-Signierung und Notarisierung nötig. Windows-Authenticode-
   Signierung ist nicht eingerichtet und benötigt ein eigenes Zertifikat
   bzw. einen Signierdienst. Zugangsdaten werden hier nicht erzeugt.

## Release

1. Dieselbe stabile Version in `package.json`, `src-tauri/tauri.conf.json`
   und `src-tauri/Cargo.toml` setzen. Mit `cargo check --manifest-path
   src-tauri/Cargo.toml` den Lockfile aktualisieren. Prüfen, testen und
   einschließlich Lockfiles committen.
2. Passenden Tag, z. B. `v0.2.0`, pushen oder den Workflow manuell starten.
   Er verlangt ein privates Repository und prüft Versionen, Deployment,
   Anmeldung und Signierkonfiguration.
3. Der Workflow prüft Typen und Tests, baut macOS ARM/Intel, Linux x64 und
   Windows x64 und lädt signierte Artefakte in einen **Release-Entwurf**.
   Uploads laufen nacheinander, damit `latest.json` keine Plattform verliert.
4. Der Verify-Job kontrolliert alle vier Plattformen, Artefakte, `.sig`-Dateien
   und die Manifest-Version. Erst nach erfolgreichen Jobs den Entwurf in
   GitHub prüfen und veröffentlichen.
5. Installierte Apps bieten die Version über Convex an. Die Erstinstallation
   beziehen berechtigte Nutzer aus dem privaten GitHub Release.

Lokaler Release-Build mit denselben Umgebungsvariablen:

```sh
bun run desktop:build
```

`desktop:prepare` generiert die ignorierte `src-tauri/tauri.release.conf.json`
mit öffentlichem Schlüssel und Convex-Endpunkt. Lokales HTTP, fehlende Schlüssel
und inkonsistente Versionen werden abgewiesen. Für updatefähige Pakete diesen
Build-Befehl verwenden; Rust weist unkonfigurierte Release-Builds ebenfalls ab.
Windows-/Linux-Pakete vor Veröffentlichung zusätzlich
auf den jeweiligen Betriebssystemen testen.

## Prüfung

```sh
bun run typecheck
bun run test
bun run build
cargo check --manifest-path src-tauri/Cargo.toml --locked
cargo test --manifest-path src-tauri/Cargo.toml --lib --locked
bunx convex run health:check '{}'
```

Tests decken Authentifizierung, private Repositories, Manifestgrenzen,
Download-Weiterleitungen, Token-Erneuerung, Update-Zustände, Abbrüche,
Signaturfehler und Speicherschutz ab. Der signierte Ende-zu-Ende-Updatepfad
benötigt eingerichtete Secrets und zwei gebaute Versionen. Native Anmelde-/
OAuth-Flows in der produktiven Webview benötigen ebenfalls einen Laufzeittest;
siehe [authentication.md](authentication.md).

Referenzen: [Tauri Updater](https://v2.tauri.app/plugin/updater/),
[Tauri Action](https://github.com/tauri-apps/tauri-action),
[Convex HTTP Actions](https://docs.convex.dev/functions/http-actions).
