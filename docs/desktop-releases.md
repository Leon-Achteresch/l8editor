# Desktop, private Releases und Convex

Privates Repository: [Leon-Achteresch/l8editor](https://github.com/Leon-Achteresch/l8editor).

## Version 1.3.0: lokaler Betrieb

Die App heißt `l8editor`. Anmeldung, Appwrite, globale Convex-Verbindungen und Cloud-Sync
sind vorübergehend deaktiviert (`LOCAL_ONLY` in
`src/auth/lib/auth-config.ts`). Projekte werden lokal bearbeitet und gespeichert.
Die App benötigt keine Backend-Konfiguration und sendet keine Auth-Anfragen.
Automatische Updates sind im lokalen Betrieb deaktiviert; neue Installer werden
weiter über den bestehenden signierten Release-Workflow verteilt. Dessen
Convex-Deployment und Paketablage bleiben bestehen und benötigen weiterhin die
bisherigen Release-Secrets, aber keine Appwrite-Konfiguration für den Build.

Canva bleibt als optionale Online-Anbindung erhalten: Erst beim Öffnen wird eine
separate Backend-Verbindung aufgebaut. Eine private lokale Installationskennung
ersetzt die Appwrite-Sitzung; Canva selbst wird weiterhin per OAuth verbunden.

Die folgenden Abschnitte dokumentieren den bisherigen Online-Betrieb.

## Verhalten

- Convex ist erforderlich. Ohne gültige `VITE_CONVEX_URL` erscheint ein
  Konfigurationsfehler. Eine globale Health-Subscription bleibt unabhängig
  von der Route aktiv; Convex verbindet seinen WebSocket automatisch neu.
  Bei Netzwerkausfällen bleiben lokale Projekte bearbeitbar. Eine dauerhafte
  Online-Verbindung lässt sich technisch nicht garantieren.
- Produktionsbuilds benötigen die native Appwrite-Anmeldung per E-Mail-Code.
  In der Entwicklung ist sie optional (`VITE_REQUIRE_AUTH=true`).
  Siehe [authentication.md](authentication.md).
- Update-Prüfung: beim Start, alle vier Stunden im Vordergrund, bei Rückkehr
  der Netzwerkverbindung und auf Anforderung. Im Browser und in unkonfigurierten
  Entwicklungsbuilds ist der native Updater deaktiviert.
- Download und Installation erfolgen automatisch; der Neustart erfolgt auf Anforderung. Tauri prüft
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

1. Tauri fragt Convex mit einem frischen Convex-JWT aus der Appwrite-Sitzung ab.
2. Convex prüft die Identität und liest veröffentlichte Releases aus der Datenbank.
3. Signierte Update-Pakete und Installer liegen in Convex Storage.
4. Die öffentliche Adresse `/downloads` bietet macOS ARM/Intel, Windows und Linux an.
   Plattformlinks enthalten die Version; veröffentlichte Versionen sind unveränderlich.

GitHub Actions baut und prüft weiterhin die Pakete im privaten Repository.
Der Verify-Job lädt sie vor der Veröffentlichung in Convex Storage hoch.
Dafür ist das Actions-Secret `CONVEX_DEPLOY_KEY` des Produktionsdeployments nötig.
GitHub-Zugriff ist für installierte Apps und Download-Nutzer nicht erforderlich.

Nur veröffentlichte stabile Releases werden angeboten. Downloads bleiben an
die ursprünglich angebotene Version gebunden. Tauri verhindert Downgrades.
Ist `ALLOWED_EMAIL_DOMAINS` gesetzt (z. B. `common-solutions.de`), prüft Convex
bei Profil, Konto und Updates die verifizierte E-Mail-Domain und weist andere
Konten mit 403 bzw. „Kein Zugang zur Beta“ ab. `ALLOWED_EMAILS` erlaubt einzelne
Adressen. Ohne beide Variablen sind alle verifizierten Appwrite-Nutzer berechtigt.

## Einmalige Einrichtung

1. Privates GitHub-Repository anlegen und als Git-Remote verbinden.
   `.env.local`, Tokens und private Schlüssel niemals einchecken.
2. Convex-Produktionsdeployment und Appwrite Cloud einrichten. Die nativen
   Auth-Variablen sind in [authentication.md](authentication.md) beschrieben.
   Funktionen mit `bunx convex deploy` bereitstellen.
3. Im Convex-Produktionsdeployment setzen:

   | Servervariable | Inhalt |
   | --- | --- |
   | `DESKTOP_GITHUB_REPOSITORY` | `owner/private-repository` |
   | `DESKTOP_GITHUB_TOKEN` | Fine-grained Token mit Contents-Leserecht für dieses Repository |
   | `ISSUES_GITHUB_TOKEN` | Fine-grained Token mit Issues-Schreibrecht für dieses Repository (KI-Chat legt darüber Issues an) |
   | `ALLOWED_EMAIL_DOMAINS` | Kommagetrennte freigegebene E-Mail-Domains, z. B. `common-solutions.de` |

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
   | `VITE_APPWRITE_ENDPOINT` | Appwrite Cloud API, z. B. `https://fra.cloud.appwrite.io/v1` |
   | `VITE_APPWRITE_PROJECT_ID` | Öffentliche Appwrite-Projekt-ID |
   | `TAURI_UPDATER_PUBLIC_KEY` | Öffentlicher Tauri-Updater-Key |

   | Actions-Secret | Inhalt |
   | --- | --- |
   | `TAURI_SIGNING_PRIVATE_KEY` | Inhalt des privaten Updater-Keys |
   | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Passwort des privaten Keys |
   | `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` | macOS Developer-ID-Signierung |
   | `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` | Apple-Notarisierung mit app-spezifischem Passwort |

   Die sechs Apple-Secrets sind optional, aber nur vollständig oder gar nicht
   gültig. Ohne sie werden macOS-Builds ad-hoc signiert und nicht notarisiert;
   Tester müssen die App beim ersten Start freigeben (siehe
   [beta-testers.md](beta-testers.md)).

   Updater-Signaturen und Betriebssystem-Code-Signierung sind unterschiedliche
   Verfahren. Für eine reibungslose Gatekeeper-Installation sind macOS-
   Developer-ID-Signierung und Notarisierung nötig. Windows-Authenticode-
   Signierung ist nicht eingerichtet und benötigt ein eigenes Zertifikat
   bzw. einen Signierdienst. Zugangsdaten werden hier nicht erzeugt.

## Release

1. Änderungen über einen Pull Request von `development` (bzw. `dev`) nach
   `main` übernehmen. Pull Requests prüfen Typen, Tests und den Frontend-Build. Vor `main` wird
   zusätzlich ein Windows-Testinstaller gebaut, installiert, gestartet und deinstalliert.
2. Jeder Push auf `main` startet den automatischen Release. Die Quellversion
   ist die Mindestversion; belegte Versionen werden automatisch per Patch erhöht.
   Ein unveröffentlichter Entwurf desselben Commits wird bei Wiederholung verwendet.
   CI setzt dieselbe Version in package.json, Tauri-Konfiguration, Cargo.toml und
   Cargo.lock, ohne zusätzliche Bot-Commits auf `main`. Der Tag referenziert den
   Quellcommit; seine Build-Version steht im Tag und Workflow-Output.
3. Der Workflow prüft zuerst die private Repository-Sichtbarkeit, Versionen,
   Convex-/Appwrite-Konfiguration, Updater-Key und, falls gesetzt, die
   Vollständigkeit der macOS-Signier- und Notarisierungs-Secrets. Danach folgen Typprüfung und die vollständige Testsuite.
4. Der Workflow erstellt `v<VERSION>` am exakt geprüften Commit und einen
   Release-Entwurf. Tags anderer Commits und bereits veröffentlichte Versionen werden niemals
   überschrieben. Pro Quellcommit wird höchstens eine stabile Version veröffentlicht.
   Fehlgeschlagene Läufe lassen sich mit identischer Version und identischem
   Commit wiederholen; dafür in Actions „Re-run all jobs“ verwenden.
5. macOS ARM/Intel, Linux x64 und Windows x64 werden gebaut; native Tests laufen
   auf den ausführbaren Runner-Zielen (Intel-macOS wird auf ARM nur gebaut).
   Der Windows-Releaseinstaller wird vor der Veröffentlichung installiert,
   gestartet und deinstalliert. Uploads laufen nacheinander, damit `latest.json`
   keine Plattform verliert.
6. Der Verify-Job kontrolliert alle vier Plattformen, nichtleere Artefakte,
   `.sig`-Dateien, deren Übereinstimmung mit den Manifest-Signaturen und die
   Manifest-Version. Zusätzlich werden alle vier Update-Pakete mit dem öffentlichen
   Updater-Schlüssel kryptographisch geprüft, einschließlich des signierten Kommentars.
   Danach deployt er die geprüften Convex-Funktionen und prüft deren Health-Endpunkt.
   Erst wenn alle Jobs erfolgreich sind, veröffentlicht er
   den stabilen Release automatisch und markiert ihn als neuesten Release.
   Bei Fehlern bleibt der Entwurf unveröffentlicht. Der gesamte Release-Ablauf
   ist gegen parallele Veröffentlichungen serialisiert.
7. Installierte Apps bieten die Version über Convex an. Die Erstinstallation
   erfolgt über https://wandering-weasel-482.eu-west-1.convex.site/downloads.

Die in der Einrichtung genannten Actions-Variablen und Secrets sowie das
produktive Convex-Backend müssen vor dem ersten Push eingerichtet sein.
`GITHUB_TOKEN` stellt Actions selbst bereit; ein zusätzlicher Schreib-Token ist
nicht nötig. Der Workflow deployt das Backend nach erfolgreichen Plattform-Builds. Der
Produktionsstand muss deshalb im Quellcommit enthalten sein; außerhalb von Git
bereitgestellte Funktionen dürfen nicht durch einen älteren Stand ersetzt werden.
Veröffentlicht Convex erfolgreich, aber ein Folgeschritt schlägt fehl, erkennt der
Wiederholungslauf dieselben veröffentlichten Signaturen und lädt sie nicht erneut hoch.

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

## Domainfreie Desktop-Anmeldung

Neue Builds verwenden Appwrite Cloud mit E-Mail-Codes. Die Anmeldung benötigt
keine eigene Domain und keine Website. Details und Tarifgrenzen stehen in
[authentication.md](authentication.md).

Die Release-Signatur bestätigt die Herkunft der Update-Pakete; sie ersetzt keinen
erfolgreichen Anmelde-, Installations- oder Update-Laufzeittest.
