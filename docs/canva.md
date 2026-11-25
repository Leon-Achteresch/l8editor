# Canva-Verknüpfung

Im Projektpanel öffnet **Canva …** die Verbindung, Design-Suche und den Medienimport.
Designs werden als PNG, MP4 oder PDF exportiert, nicht als editierbare Canva-Ebenen.
Die Desktop-App speichert Medien im persistenten App-Datenordner `canva/` und importiert
sie ins Projekt. Importlimit: 100 MB pro Datei. Im Browser ist Canva nicht verfügbar.

## Einrichtung

l8editor hat kein Backend. Jede Installation verbindet sich mit einer eigenen
Canva-Integration des Nutzers:

1. Im [Canva Developer Portal](https://www.canva.com/developers/integrations) eine
   Integration anlegen.
2. Scopes aktivieren: `design:meta:read`, `design:content:read`.
3. Redirect-URL eintragen: `http://127.0.0.1:43117/canva/callback`.
4. Im Editor **Canva …** öffnen, Client-ID und Client-Secret eintragen und speichern.
5. **Canva verbinden** wählen, im Browser autorisieren, zum Editor zurückkehren.

Eine nicht eingereichte Integration funktioniert für das eigene Canva-Konto bzw. die im
Portal freigegebenen Nutzer.

## Sicherheit und Grenzen

Client-ID, Client-Secret und Tokens liegen ausschließlich im System-Schlüsselbund
(Keychain, Credential Manager, Secret Service). Die Anmeldung nutzt PKCE und einen
einmaligen State. Die App nimmt den Rückruf zehn Minuten lang nur auf `127.0.0.1:43117`
an. „Trennen“ entfernt die Tokens, „Zugangsdaten entfernen“ zusätzlich Client-ID und
Secret. Eine erteilte Freigabe kann außerdem in Canva widerrufen werden.

Diese Anbindung importiert eigene Designs. Die Canva-Asset-API stellt für
bestehende Uploads Metadaten und Vorschaubilder bereit, keine Original-Download-URL.
Ordner-/Asset-Browsing und Stock-Suche sind deshalb nicht Bestandteil dieses Imports.

Referenzen: https://www.canva.dev/docs/connect/authentication/
https://www.canva.dev/docs/connect/api-reference/exports/create-design-export-job/
