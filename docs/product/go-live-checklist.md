# Go-live-Checkliste für Nutzeraktionen

Diese Schritte benötigen Zugriff auf Konten oder Secrets des Nutzers. Private
Schlüssel gehören nicht ins Repository und dürfen nicht in Logs oder Chats
kopiert werden.

## Lizenzschlüsselpaar

1. Im Repository `l8editor` lokal `bun scripts/license-keygen.mjs` ausführen.
2. Die ausgegebene `privateKey`-Zeile sofort in den Secret-Manager des gewählten
   Website-Hostings als `L8EDITOR_LICENSE_PRIVATE_KEY` übernehmen.
3. Die ausgegebene `publicKey`-Zeile als GitHub Actions Repository Variable
   `L8EDITOR_LICENSE_PUBLIC_KEY` im Repository `Leon-Achteresch/l8editor`
   hinterlegen.
4. Die lokale Ausgabe sicher löschen. Den privaten Schlüssel niemals in Git
   einchecken.

Der Release-Workflow muss die öffentliche Variable beim Erstellen der Builds
an Rust übergeben (B5). Die Website verwendet den privaten Schlüssel zum
Signieren ausgestellter Lizenzen (B4).

## Noch vorzubereiten

- Apple Developer ID Secrets im Repository `Leon-Achteresch/l8editor` setzen
  (B5).
- Windows-Zertifikat-Secrets setzen oder ein Code-Signing-Zertifikat auswählen
  (B5).
- Zahlungsanbieter-Konto und Produkt anlegen und den API-Token beim
  Website-Hosting als Secret setzen (B4).
- Domain `l8editor.app` sichern und DNS für den Website-Host setzen (B6).
- Rechtstexte prüfen und offene Angaben ergänzen (B7).
- Bericht `src/generated/third-party-licenses.txt` und MPL-Quellbereitstellung sowie
  Änderungs-Offenlegung vor Veröffentlichung rechtlich prüfen lassen (B8).
- Repository `development` nach `main` zur Freigabe vorlegen, wenn alle
  Go-live-Gates erfüllt sind.
