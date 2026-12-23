# Datenschutzerklärung

> **Entwurf, nicht geprüft.** Vorlage aus
> `l8db-website/app/(legal)/datenschutz`, angepasst an l8editor. Erst nach
> Prüfung durch den Nutzer veröffentlichen.

Diese Erklärung gilt für die Website l8editor.app und die Desktop-App
l8editor. l8editor arbeitet lokal, ohne Konto und ohne Telemetrie. Daten
verlassen dein Gerät nur in den unten genannten Fällen.

## 1. Verantwortlicher

Leon Achteresch, Seippelstr. 2, 44803 Bochum, Deutschland
E-Mail: support@l8editor.app

Ein Datenschutzbeauftragter ist nicht bestellt und gesetzlich nicht
erforderlich.

## 2. Website

### Hosting und Server-Logs

Beim Aufruf verarbeitet der Server technisch notwendige Daten: IP-Adresse,
Zeitpunkt, aufgerufene Adresse, übertragene Datenmenge, Browser-Kennung und
Statuscode. Diese Daten dienen der Auslieferung und der Sicherheit der Website
und werden gelöscht, sobald sie dafür nicht mehr benötigt werden.
Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO.

### Keine Cookies, kein Tracking

Die Website setzt keine Tracking- oder Marketing-Cookies und bindet keine
Analyse-Dienste ein. Schriften werden vom eigenen Server ausgeliefert.

### Downloads und Links

Downloads und Links zum Quellcode führen zu GitHub (GitHub, Inc., USA). Erst
mit dem Klick verarbeitet GitHub deine Daten nach eigener
Datenschutzerklärung.

### Kauf und Lizenzausstellung

Den Kauf von l8editor Pro wickelt Polar als Wiederverkäufer ab. Polar
verarbeitet dafür Name, E-Mail-Adresse, Rechnungs- und Zahlungsdaten nach
eigener Datenschutzerklärung. Nach dem Kauf prüft eine Funktion dieser Website
den Lizenzschlüssel bei Polar und gibt eine signierte Lizenz zurück. Sie enthält
deine E-Mail-Adresse, das Ausstellungsdatum und das Ende des Update-Zeitraums.
Die Website speichert davon nichts. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b
DSGVO (Vertragserfüllung).

## 3. Desktop-App: automatische Verbindungen

Die App prüft ohne Konto und ohne Kennung bei GitHub, ob eine neue Version
vorliegt: beim Start und danach alle 4 Stunden, solange das Fenster sichtbar
ist. Dabei werden nur deine IP-Adresse und technische Verbindungsdaten
übertragen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte
Interesse liegt in sicherer, aktueller Software.

Die App sendet keine Absturzberichte, Nutzungsdaten oder Statistiken.

## 4. Lizenzaktivierung

Gibst du in der App einen Lizenzschlüssel ein, ruft sie einmal die
Lizenzfunktion dieser Website auf (siehe Abschnitt 2). Danach prüft die App die
Lizenz offline. Alternativ lädst du die Lizenzdatei auf der Website herunter und
öffnest sie in der App; dann entsteht keine Verbindung.

## 5. Funktionen, die du selbst einrichtest

Folgende Verbindungen entstehen nur, wenn du sie einrichtest oder auslöst. Die
App überträgt die Daten direkt an den jeweiligen Anbieter; wir erhalten davon
nichts. Es gelten die Datenschutzbestimmungen dieser Anbieter.

- KI-Assistent über dein ChatGPT-Konto (installiertes Codex), dein
  Claude-Konto (installiertes Claude Code) oder mit deinem eigenen Schlüssel
  bei Anthropic oder einem OpenAI-kompatiblen Anbieter deiner Wahl. Dabei gehen
  deine Eingaben, der bisherige Chatverlauf, Projektangaben (Ebenen, Zeiten,
  Eigenschaften), der Stand einer laufenden Führung und bei Bedarf Vorschaubilder des Projekts an diesen Anbieter.
  l8editor liest die Zugangsdaten von Codex und Claude Code nicht. Mit Ollama
  oder LM Studio bleibt alles auf deinem Gerät.
- Canva-Verbindung zum Importieren deiner Designs. Die Anmeldung läuft über
  Canva; die App lädt die gewählten Designs von Canva herunter.
- Problem melden: Die App baut aus deiner Beschreibung einen Text. Du siehst,
  änderst und kürzt ihn, bevor etwas dein Gerät verlässt. App-Version,
  Betriebssystem, Projektgröße, letzte Fehlermeldungen und auf Wunsch ein Bild
  der App ohne Medien kommen dazu; jeden Teil kannst du abwählen. Pfade,
  Schlüssel, dein Benutzername und Namen und Texte aus dem Projekt werden
  vorher entfernt. Senden kannst du über ein GitHub-Formular im Browser oder,
  nur auf Klick, über die GitHub-CLI mit deinem Konto. Ist die CLI installiert,
  lässt die App sie beim Öffnen des Formulars prüfen, ob du angemeldet bist;
  dabei fragt die CLI bei GitHub nach. Der Inhalt ist
  öffentlich, sobald du ihn absendest. Während das Formular offen ist, lädt die
  App ohne Anmeldung die offenen Meldungen von GitHub, um ähnliche zu zeigen;
  deine Beschreibung wird dabei nicht übertragen. Hilft dir die KI beim
  Schreiben, gehen deine Worte und die bereinigten Angaben an deinen KI-Anbieter.
- MCP-Zugriff durch KI-Programme auf deinem Gerät (etwa Claude Desktop). Die
  Verbindung bleibt lokal; was das Programm weitergibt, regelt dessen Anbieter.

## 6. Lokale Daten

API-Schlüssel, Lizenz und Testphase liegen im Schlüsselbund deines
Betriebssystems. Projekte, Einstellungen und das MCP-Protokoll
(`mcp-audit.jsonl`) bleiben auf deinem Gerät. Der letzte Chat mit dem
KI-Assistenten liegt je Projekt ohne Bilder im Ordner `chats` der App-Daten;
„Neues Gespräch“ löscht ihn. Nicht gesendete Meldungen (ohne Bild), die letzten
fünf Fehlermeldungen und die letzte Absturzmeldung (`last-crash.txt`) bleiben
ebenfalls lokal. Fehlermeldungen und Absturz zeigt die App nur 24 Stunden lang an.

## 7. Empfänger in Drittländern

GitHub, Inc. hat ihren Sitz in den USA und ist nach dem EU-US Data Privacy
Framework zertifiziert; eine Übermittlung stützt sich auf den
Angemessenheitsbeschluss der EU-Kommission (Art. 45 DSGVO). Für Anbieter, die
du selbst wählst (Abschnitt 5), gelten deren Angaben.

## 8. Deine Rechte

Du hast nach der DSGVO das Recht auf

- Auskunft (Art. 15), Berichtigung (Art. 16) und Löschung (Art. 17),
- Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20),
- Widerspruch gegen Verarbeitungen aus berechtigtem Interesse (Art. 21),
- Widerruf einer Einwilligung mit Wirkung für die Zukunft (Art. 7 Abs. 3),
- Beschwerde bei einer Datenschutz-Aufsichtsbehörde (Art. 77).

Stand: Entwurf vom 12. Dezember 2026

## Offene Angaben für den Nutzer

- Hosting-Anbieter der Website mit Anschrift und Serverstandort eintragen.
- Zahlungsanbieter bestätigen (D06: Polar) und dessen Sitz, Drittlandbezug und
  Datenschutzerklärung verlinken.
- Speicherdauer der Server-Logs festlegen.
- Prüfen, ob die automatische Update-Prüfung abschaltbar sein muss; die App
  bietet dafür heute keinen Schalter.
- Liste der KI-Anbieter mit den in der App angebotenen Profilen abgleichen,
  bevor die Seite online geht.
- Abschnitt 4 gilt erst mit B4; bis dahin prüft die App Schlüssel nur offline.
