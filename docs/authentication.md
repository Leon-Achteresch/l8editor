# Native Anmeldung mit Appwrite und Convex

Die installierte App verwendet Appwrite Cloud (Frankfurt) für E-Mail-Codes.
Konten werden beim ersten Anmelden angelegt und durch den Code verifiziert.
Eine eigene Domain, Website, Browser-Weiterleitung und ein eigener Maildienst
sind nicht erforderlich. Erneutes Anmelden ist zugleich die Kontowiederherstellung.

## Ablauf

1. Rust fordert einen E-Mail-Code mit Sicherheitsphrase an. Die Phrase erscheint
   in App und E-Mail; der Nutzer vergleicht sie und gibt den sechsstelligen Code ein.
2. Rust erstellt die Appwrite-Sitzung und speichert deren Cookie ausschließlich
   im Betriebssystem-Schlüsselbund. Der Webview erhält nur das öffentliche Profil.
   Ohne verfügbaren Schlüsselbund gibt es keinen unsicheren Ersatzspeicher.
3. Für Convex erstellt Rust ein kurzlebiges Appwrite-JWT und sendet es an
   `/auth/appwrite/token` des fest konfigurierten Convex-Deployments.
4. Convex prüft das JWT durch Appwrites Account-API. Nur aktive Konten mit
   verifizierter E-Mail erhalten ein RS256-JWT für Audience `l8editor`, gültig fünf
   Minuten. Der private Signierschlüssel bleibt im Convex-Backend.
5. Convex prüft Signatur, Issuer, Audience und Ablauf über die öffentliche JWKS.
   Die bestehende Firmen-Domain-Freigabe bleibt erhalten; `ALLOWED_EMAILS` erlaubt
   einzelne vollständige E-Mail-Adressen, ohne deren gesamte Domain freizugeben.

Appwrite-Sitzungen werden beim Abmelden widerrufen. Bei fehlender Verbindung
werden die lokalen Zugangsdaten trotzdem entfernt und der Fehler angezeigt.
Bereits ausgegebene Convex-JWTs laufen spätestens nach fünf Minuten ab.
Bei Netzfehlern bleibt eine vorhandene Sitzung erhalten; widerrufene Sitzungen
werden beim nächsten Tokenabruf entfernt. Bereits freigegebene lokale Projekte
bleiben offline zugänglich. Ein Kontowechsel isoliert den lokalen Arbeitsbereich.

## Konfiguration

GitHub Actions benötigt `VITE_APPWRITE_ENDPOINT` und `VITE_APPWRITE_PROJECT_ID`
als öffentliche Variablen sowie `VITE_CONVEX_URL`. Appwrite muss Email OTP und JWT
aktivieren; die Windows-App ist mit `com.leon.l8editor` registriert.

Convex benötigt `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`,
`APPWRITE_AUTH_PRIVATE_KEY` (PKCS8 PEM) und `APPWRITE_AUTH_JWKS` (JSON mit dem
öffentlichen RS256-Schlüssel, `kid: appwrite-1`). Die bereitgestellte
`CONVEX_SITE_URL` wird als Issuer verwendet. Private Schlüssel und Cookies nie
als `VITE_`-Variable speichern. Die ältere Clerk-Konfiguration wird nur für bereits
installierte interne Clients weiter akzeptiert, solange
`CLERK_JWT_ISSUER_DOMAIN` gesetzt ist. Neue Builds enthalten keinen Clerk-Client.

Appwrite Free hat Nutzungslimits und kann inaktive Projekte pausieren. Der
kostenlose Tarif ist keine Verfügbarkeitsgarantie. Es wurde kein kostenpflichtiger
Tarif und keine Abrechnung aktiviert.

Referenzen: [Appwrite E-Mail-OTP](https://appwrite.io/docs/products/auth/email-otp),
[Appwrite JWT](https://appwrite.io/docs/products/auth/jwt),
[Convex Custom JWT](https://docs.convex.dev/auth/advanced/custom-jwt),
[Appwrite Free](https://appwrite.io/docs/advanced/billing/free).
