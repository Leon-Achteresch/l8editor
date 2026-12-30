# Datenschutzerklärung

> **Entwurf, nicht geprüft.** Die Abschnitte zur Desktop-App beschreiben sachlich,
> was der Code tut. Das ist keine Rechtsberatung. Vor der Veröffentlichung muss eine
> fachkundige Person den ganzen Text prüfen; offene Angaben stehen am Ende.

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

## 3. Desktop-App: Kurzfassung

- Projekte, Videos und Einstellungen bleiben auf deinem Rechner, außer du lädst
  jemanden zum gemeinsamen Bearbeiten ein. Es gibt kein Konto und keine
  Nutzungsstatistik.
- Schreibst du dem KI-Chat, gehen deine Nachricht und Angaben aus dem Projekt
  an den Anbieter, den du gewählt hast, zum Beispiel ChatGPT.
- Läuft das KI-Modell auf deinem Rechner, zum Beispiel mit Ollama, bleibt auch
  der Chat hier.
- Aus Canva holt l8editor nur Designs, wenn du es verbindest. Hochgeladen wird
  nichts.
- Beim Start fragt l8editor bei GitHub nach einer neuen Version. Das kannst du
  abschalten.

Dieselbe Kurzfassung und die Übersicht aus Abschnitt 4 stehen in der App unter
Einstellungen → Datenschutz.

## 4. Desktop-App: Was den Rechner verlässt

Die App überträgt die Daten direkt an den genannten Empfänger. Wir erhalten
davon nichts, außer bei der Lizenzaktivierung und bei Meldungen, die du selbst
absendest. Jeder Empfänger sieht wie bei jeder Internetverbindung deine
IP-Adresse. Es gelten seine Datenschutzbestimmungen.

### Von selbst

**Neue Versionen** · `github.com`, `release-assets.githubusercontent.com`
Beim Start, danach alle vier Stunden und sobald die Internetverbindung
zurückkehrt, jeweils nur bei sichtbarem Fenster. Die App lädt dabei eine kleine
Datei mit der neuesten Versionsnummer und den Neuerungen, ohne Kennung und ohne
Angaben über dich. In der Einstellung „Automatisch installieren“ lädt sie auch
das Update. Unter Einstellungen → Updates & System → „Neue Versionen“ stellst du
auf „Nur von Hand suchen“ um; dann entsteht keine automatische Verbindung.
Selbst gebaute Versionen und Pakete aus einer Paketverwaltung suchen nie.
Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse liegt
in sicherer, aktueller Software.

**Browser-Technik unter Windows** · in der Regel keine Verbindung
Die Oberfläche läuft in WebView2 von Microsoft. Dieses Programm meldet sich von sich
aus bei Microsoft und lädt eigene Bausteine nach. l8editor schaltet beides ab. Fehlt
WebView2 auf dem Rechner, lädt es der Installer bei der Installation von Microsoft. Kann
die App ihr Fenster nicht öffnen, bietet sie das Installationsprogramm an; erst mit „Ja“
lädt es dein Browser über `go.microsoft.com` von Microsoft. Wird
der allererste Start der App abgebrochen, meldet sich WebView2 beim nächsten Start
einmal bei Microsoft; was es dabei sendet, legt Microsoft fest. Stürzt
WebView2 selbst ab, entscheiden deine Windows-Einstellungen, ob Microsoft einen
Absturzbericht bekommt.

### Nur wenn du es auslöst

**KI-Chat** · je nach Anbieter, bei eigenem Anthropic-Schlüssel `api.anthropic.com`

| Anbieter | Weg | Empfänger |
| --- | --- | --- |
| ChatGPT | installiertes Codex mit deinem ChatGPT-Konto | OpenAI (USA) |
| Anthropic | dein API-Schlüssel | Anthropic (USA) |
| Eigener Endpunkt | die Adresse, die du einträgst | Betreiber dieser Adresse |
| Ollama, LM Studio | Programm auf deinem Rechner | niemand, außer bei Ollama-Modellen mit „cloud“ im Namen: Ollama |

- Beim Öffnen des Chats fragt die App, ob du angemeldet bist, und lädt die Liste
  der Modelle. Hast du noch keinen Anbieter gewählt, fragt sie Codex.
  Einem Modell hinter einem eigenen Endpunkt, bei Ollama und bei LM Studio stellt sie
  nach jedem App-Start eine kurze Testfrage, bei fremden Anbietern erst nach dem
  Hinweis unten. Angaben aus dem Projekt sind nie dabei.
- Mit jeder Nachricht gehen mit: deine Eingabe, das bisherige Gespräch samt
  Ergebnissen der Werkzeuge, die aktuelle Auswahl und der Stand einer laufenden
  Führung. Die KI liest dazu aus dem Projekt, was sie braucht: Namen von Medien,
  Kompositionen und Ebenen, Texte, Zeiten, Eigenschaften, Messwerte zum Ton wie
  Lautstärke, Pausen und Takt, die Speicherorte von Projekt, Medien, Farbdateien (LUT)
  und Exporten und die Namen deiner installierten Schriften. In einem Speicherort kann
  dein Benutzername stehen.
- Bei Bedarf gehen verkleinerte Vorschaubilder deines Projekts mit. Mediendateien
  und Ton überträgt der Chat nicht.
- Im KI-Studio sieht sich die KI auch dein Material an: Es gehen verkleinerte Einzelbilder
  aus deinen Videos und Bildern mit und das Gesprochene als Text mit Zeiten. Den Text
  erkennt dein Rechner. Video- und Tondateien überträgt auch das Studio nicht. Vor der
  ersten Nachricht aus dem Studio zeigt die App dafür einen eigenen Hinweis.
- Hängst du ein Video oder Bild als Stilvorlage an, wertet dein Rechner es aus. An
  die KI gehen eine Beschreibung des Stils und höchstens 16 kleine Einzelbilder, nie
  die Datei und nie ihr Name. Die Bilder kannst du vorher ansehen und abwählen.
- Bevor die KI Ordner, Einstellungen, Vorlagen oder Angaben über deinen Rechner
  liest, deine Dateien ändert, neue anlegt oder löscht oder etwas herunterlädt, fragt
  die App dich. Das gilt auch für jede Datei, die noch nicht im Projekt ist, für das
  Leeren des Verlaufs und für das Abbrechen eines Exports. Ohne Rückfrage erfährt sie
  außerhalb des Projekts nur die Speicherorte von Projekt, Medien, Farbdateien (LUT)
  und Exporten und die Namen der Schriften.
- Stellst du im KI-Studio „Selbstständig“ ein, schreibt die KI ohne Rückfrage in den Ordner
  des Projekts, zum Beispiel fertige Videos. Alles andere fragt sie weiter.
- Vor der ersten Nachricht an einen Anbieter zeigt die App einmal, was gesendet
  wird. Vorher lässt sich nichts senden.
- l8editor liest die Zugangsdaten von Codex nicht. Nutzungsstatistik und
  Fehlerberichte von Codex schaltet die App bei jedem Start ab, den sie selbst
  auslöst.
- Ein Gespräch, das auf deinem Rechner geführt wurde, sendet die App nicht an
  einen anderen Anbieter. Ollama-Modelle mit „cloud“ im Namen laufen nicht auf
  deinem Rechner, sondern bei Ollama; die App behandelt sie wie einen fremden
  Anbieter.

**Untertitel aus Sprache** · dein eigener Endpunkt
Beim Klick auf „Transkribieren“ geht der gemischte Ton der Komposition als
Tondatei an die Adresse, die du im KI-Chat als eigenen Endpunkt eingetragen hast.
Der Dialog nennt sie. Die Datei liegt nur währenddessen im temporären Ordner.

**Canva** · `api.canva.com`, `www.canva.com`, `*.canva.com`
Du meldest dich im Browser bei Canva an und erlaubst der App nur das Lesen deiner
Designs. Danach gehen dein Suchwort und die Auswahl an Canva; die App lädt
Vorschaubilder und die gewählten Designs herunter. Aus deinem Projekt wird nichts
übertragen.

**Problem melden** · `api.github.com`, `github.com`
Die App baut aus deiner Beschreibung einen Text. Du siehst, änderst und kürzt ihn,
bevor etwas dein Gerät verlässt. App-Version, Betriebssystem, Projektgröße, letzte
Fehlermeldungen und auf Wunsch ein Bild der App ohne Medien kommen dazu; jeden Teil
kannst du abwählen. Pfade, Schlüssel, dein Benutzername und Namen und Texte aus dem
Projekt werden vorher entfernt. Senden kannst du über ein GitHub-Formular im Browser
oder, nur auf Klick, über die GitHub-CLI mit deinem Konto. Ist die CLI installiert,
lässt die App sie prüfen, ob du angemeldet bist; dabei fragt die CLI bei GitHub nach.
Ihre Nutzungsstatistik schaltet die App dafür ab. Außerdem lädt die App ohne Anmeldung
die offenen Meldungen von GitHub, um ähnliche zu zeigen; deine Beschreibung wird dabei
nicht übertragen. Beides geschieht, sobald eine Meldung offen ist, also auch bei einem
Entwurf im KI-Chat. Der Inhalt ist öffentlich, sobald du ihn absendest.
Hilft dir die KI beim Schreiben, gehen deine Worte und die bereinigten Angaben an
deinen KI-Anbieter.

**l8editor Pro** · `l8editor.app`
Gibst du einen Lizenzschlüssel ein, sendet die App ihn einmal an die Lizenzfunktion
dieser Website (siehe Abschnitt 2). Danach prüft sie die Lizenz offline. Alternativ
lädst du die Lizenzdatei auf der Website herunter und öffnest sie in der App; dann
entsteht keine Verbindung.

**Modelle für Masken und Gesichter** · `raw.githubusercontent.com`, `storage.googleapis.com`
Freistellen und Gesichtserkennung laufen auf deinem Rechner und kommen ohne
Download aus. Ein genaueres Modell lädt die App nur, wenn du dem ausdrücklich
zustimmst, auch wenn die KI danach fragt. Übertragen wird dabei nichts aus deinem
Projekt.

**Modelle für Spracherkennung** · `huggingface.co`, `*.hf.co`
Aus Sprache Text mit Wortzeiten zu machen läuft auf deinem Rechner, der Ton verlässt
ihn nicht. Das Modell dafür (290 oder 967 MB) lädt die App erst, wenn du zustimmst,
auch wenn die KI danach fragt. Übertragen wird dabei nichts aus deinem Projekt.
Fertige Abschriften liegen im Medien-Cache auf deinem Rechner.

**Skills für die KI** · `api.github.com`, `raw.githubusercontent.com`
Ein Skill ist eine Anleitung aus Textdateien, die der KI im KI-Studio Handwerk beibringt.
Suchst du nach Skills, gehen deine Suchwörter ohne Anmeldung an die öffentliche Suche von
GitHub, erst wenn du die Suche startest, nicht beim Tippen. Will die KI dort suchen, fragt
die App dich beim ersten Mal; sie wählt dann die Suchwörter. Diese Zustimmung kannst du
jederzeit zurücknehmen. Öffnest du einen Link zu einem Skill oder siehst nach einer neuen
Fassung, lädt die App die Texte von GitHub. Übertragen wird dabei nur der Link. Du siehst den ganzen Text, bevor du
ihn hinzufügst; Programme daraus führt die App nie aus. Sein Text geht danach mit
deinen Nachrichten an deinen KI-Anbieter, wenn die KI ihn liest. Das Verzeichnis
skills.sh öffnet sich nur auf Klick in deinem Browser.

**Schriften von Google** · `fonts.google.com`, `fonts.gstatic.com`
Sucht oder lädt die KI im KI-Studio eine Schrift, fragt die App dich beim ersten Mal.
Stimmst du zu, lädt sie die Liste der Schriften und die gewählten Dateien direkt von
Google. Übertragen wird der Name der Schrift, aus deinen Projekten nichts. Die Dateien
liegen danach samt Lizenz im Projektordner, ein fertiges Video braucht keine Verbindung.
Die Zustimmung kannst du jederzeit zurücknehmen.

**Andere KI-Programme (MCP)** · nur auf deinem Rechner
Der Zugang für Programme wie Claude Desktop ist ausgeschaltet, bis du ihn unter
Einstellungen → KI & MCP einschaltest. Die Verbindung bleibt auf deinem Rechner und
ist mit einem Schlüssel geschützt. Das Programm kann Projektangaben und
Vorschaubilder lesen und an seinen Anbieter weitergeben.

**Gemeinsam bearbeiten** · direkt die Rechner der anderen, kein Server
Die Funktion ist ausgeschaltet, bis du sie unter Einstellungen → Allgemein
einschaltest. Startest du dann eine Sitzung, nimmt dein Rechner Verbindungen aus dem
gewählten Netz an, bis du sie beendest. Trittst du einer bei, verbindet sich die App mit
der Adresse aus dem Einladungscode. Die Verbindung ist verschlüsselt und braucht den Code.

- Als Gastgeber sendest du den Gästen das Projekt, seinen Namen, seine Medien und die
  Schriften mit Weitergabe-Recht. Dateinamen sehen sie, deine Ordner nicht. Was angekommen ist,
  behalten sie auch nach der Sitzung.
- Als Gast sendest du dem Gastgeber deine Änderungen.
- Alle in der Sitzung sehen den Namen, den du eingibst, deine Auswahl, deinen
  Abspielkopf und deinen Mauszeiger.
- Nutzt jemand in der Sitzung den KI-Chat, gehen Angaben aus dem gemeinsamen Projekt an
  dessen Anbieter.

Kaufseite, Canva-Anmeldung, Canva-Entwicklerseite und Meldungen öffnen sich in
deinem Browser. Liegen Projekt oder Medien auf einem Netzlaufwerk, liest und schreibt
die App dort.

## 5. Desktop-App: Was auf dem Rechner liegt

| Was | Wo |
| --- | --- |
| Projekte, Exporte | die Ordner, die du wählst |
| API-Schlüssel, eigener Endpunkt, Canva-Anmeldung, Lizenz, Beginn der Testphase | Schlüsselbund des Betriebssystems |
| Einstellungen, Tastenkürzel, Sicherungen | Ordner `engine` der App-Daten |
| Geladene Modelle | Ordner `L8 Engine/models` neben den App-Daten |
| Letztes KI-Gespräch je Projekt, ohne Bilder | Ordner `chats` der App-Daten; „Neues Gespräch“ löscht es |
| Auswertung der letzten 40 Stilvorlagen mit ihren kleinen Einzelbildern | Ordner `references` der App-Daten |
| Aufnahmen mit dem Mikrofon | Ordner `Aufnahmen` neben dem Projekt; ohne gespeichertes Projekt Ordner `Aufnahmen` der App-Daten |
| Gesprochene Nachrichten im KI-Studio | Ordner `Diktat` im Cache der App, nur solange die Erkennung läuft; danach gelöscht, nach einem Absturz beim nächsten Start |
| Medien aus einer gemeinsamen Sitzung, bei der du Gast warst | Ordner `l8editor/Gemeinsam bearbeitet` in deinen Dokumenten |
| Importierte Canva-Designs | Ordner `canva` der App-Daten |
| MCP-Einstellung und Protokoll der MCP-Aufrufe (Werkzeug, Zeit, Ergebnis) | `mcp.json` und `mcp-audit.jsonl` der App-Daten; das Protokoll lässt sich leeren |
| Letzte Absturzmeldung | `last-crash.txt` der App-Daten |
| Oberfläche, zuletzt geöffnete Projekte, bestätigte KI-Hinweise (mit der Adresse eines eigenen Endpunkts), nicht gesendete Meldungen (ohne Bild), die letzten fünf Fehlermeldungen | Browser-Speicher der App |
| Zwischenspeicher für Vorschau, Ton und Vorschaubilder | Cache-Ordner, ab Werk `L8 Engine` im lokalen Datenordner, einstellbar unter „Speicher & Leistung“ |

„Projekt übergeben“ speichert ein Paket dort, wo du es willst, und verschickt nichts.
Es enthält Projekt, Medien, Schriften mit Weitergabe-Recht und deine Notiz. Ordnerpfade
entfernt die App; Angaben in den Medien selbst, zum Beispiel der Aufnahmeort eines
Fotos, bleiben erhalten.

Fehlermeldungen und Absturz bietet die App nur 24 Stunden lang für eine Meldung an.
Für eine KI-Antwort über Codex legt sie Anweisungen und
Vorschaubilder in einen temporären Ordner und löscht ihn danach.

Das Mikrofon nutzt die App nur in zwei Fällen. Unter „Ton aufnehmen“ nimmt sie auf,
sobald du auf „Aufnehmen“ klickst, höchstens 30 Minuten am Stück. Die Datei bleibt auf
deinem Rechner, bis du sie löschst. Nur „Transkribieren“ sendet den Ton einer
Komposition, siehe Abschnitt 4. Die KI und Programme mit MCP-Zugang können keine Aufnahme
starten.

Im KI-Studio hört die App zu, sobald du „Nachricht sprechen“ anklickst oder das Kürzel
drückst, höchstens 5 Minuten. Den Ton macht das Sprachmodell auf deinem Rechner zu Text,
er wird nie verschickt. Danach löscht die App ihn und merkt sich auch keine Abschrift.
Mit „Senden“ geht nur der Text an deinen KI-Anbieter, wie eine getippte Nachricht.

Unter Windows erlaubt die App ihrer eigenen Oberfläche den Zugriff auf das Mikrofon
auch, sobald du den Bereich „Wiedergabe“ in den Einstellungen öffnest. Nur so nennt
Windows die Namen der Ausgabegeräte. Aufgenommen wird dabei nichts. Eine spätere Aufnahme
startet dann ohne weitere Abfrage.

## 6. Empfänger in Drittländern

GitHub, Inc. hat ihren Sitz in den USA und ist nach dem EU-US Data Privacy
Framework zertifiziert; eine Übermittlung stützt sich auf den
Angemessenheitsbeschluss der EU-Kommission (Art. 45 DSGVO). Für Anbieter, die
du selbst wählst (Abschnitt 4), gelten deren Angaben.

## 7. Deine Rechte

Du hast nach der DSGVO das Recht auf

- Auskunft (Art. 15), Berichtigung (Art. 16) und Löschung (Art. 17),
- Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20),
- Widerspruch gegen Verarbeitungen aus berechtigtem Interesse (Art. 21),
- Widerruf einer Einwilligung mit Wirkung für die Zukunft (Art. 7 Abs. 3),
- Beschwerde bei einer Datenschutz-Aufsichtsbehörde (Art. 77).

Stand: Entwurf vom 23. Dezember 2026

## Offene Angaben für den Nutzer

- Hosting-Anbieter der Website mit Anschrift und Serverstandort eintragen.
- Zahlungsanbieter bestätigen (D06: Polar) und dessen Sitz, Drittlandbezug und
  Datenschutzerklärung verlinken.
- Speicherdauer der Server-Logs festlegen.
- Den ganzen Text durch eine fachkundige Person prüfen lassen, besonders die
  Rechtsgrundlagen und Abschnitt 6 (Drittländer: OpenAI, Anthropic, Google und
  Canva fehlen dort noch).
- Klären, ob die Update-Suche ab Werk an sein darf; abschalten lässt sie sich.
