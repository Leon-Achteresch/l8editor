# Canva-Verknüpfung

Im Projektpanel öffnet **Canva …** die Verbindung, Design-Suche und den Medienimport.
Designs werden als PNG, MP4 oder PDF exportiert, nicht als editierbare Canva-Ebenen.
Die Desktop-App speichert Medien im persistenten App-Datenordner `canva/` und importiert
sie ins Projekt. Im Browser erfolgt ein Download. Importlimit: 100 MB pro Datei.
Unterstützte Formate hängen vom jeweiligen Design und den Canva-Berechtigungen ab.

## Einrichtung

1. Im Canva Developer Portal eine öffentliche/private App mit OAuth-Code-Flow erstellen.
2. Scopes aktivieren: `design:meta:read`, `design:content:read`.
3. Redirect-URL: `https://<deployment>.convex.site/canva/callback` registrieren.
4. Im Convex-Backend `CANVA_CLIENT_ID` und `CANVA_CLIENT_SECRET` setzen
   (nie als `VITE_`-Variablen). `CONVEX_SITE_URL` wird von Convex bereitgestellt.
5. Backend samt Schema deployen (`bunx convex deploy`) und App starten.
6. **Canva verbinden** wählen, im neuen Fenster autorisieren, zum Editor zurückkehren.

Für fremde Nutzer muss Canva die öffentliche Integration freigeben. Im Entwicklungsmodus
gelten die im Canva-Portal hinterlegten Nutzerfreigaben.

## Sicherheit und Grenzen

PKCE und einmaliger OAuth-State mit zehn Minuten Gültigkeit; Tokens ausschließlich im
Backend, getrennt pro angemeldetem Nutzer. Refresh wird gegen parallele Verwendung
abgesichert. „Trennen“ entfernt lokale Tokens; eine erteilte Freigabe kann zusätzlich in
Canva widerrufen werden. Es werden keine Canva-Tokens an den Browser ausgegeben.

Diese erste Anbindung importiert eigene Designs. Die Canva-Asset-API stellt für
bestehende Uploads Metadaten und Vorschaubilder bereit, keine Original-Download-URL.
Ordner-/Asset-Browsing und Stock-Suche sind deshalb nicht Bestandteil dieses Imports.
MP4-Designexporte werden unterstützt; das Auflisten von Video-Assets über die Ordner-API
wird von Canva derzeit nicht unterstützt.

Referenzen: https://www.canva.dev/docs/apps/rest-apis/authentication/
https://www.canva.dev/docs/apps/rest-apis/reference/exports/create-design-export-job/
https://www.canva.dev/docs/apps/rest-apis/reference/assets/get-asset/
