# Gemeinsam bearbeiten

Bis zu acht Personen bearbeiten ein Projekt gleichzeitig, direkt zwischen ihren
Rechnern, ohne Server und ohne Konto. Die Funktion ist ab Werk aus:
„Einstellungen“ → „Allgemein“ → „Gemeinsam bearbeiten“. Sie ist experimentell: nur mit
Personen nutzen, denen man vertraut.

## Benutzen

1. Einladen: „Datei“ → „Gemeinsam bearbeiten …“ → „Sitzung starten“. Den Code
   weitergeben, zum Beispiel im Chat.
2. Beitreten: denselben Eintrag öffnen, „Beitreten“ wählen, Code einfügen.
3. Die farbigen Kreise oben rechts zeigen, wer da ist. Dort liegen Code, Rollen,
   „Folgen“, „Änderungen zurücknehmen“, „Entfernen“ und „Beenden“.

Unter Windows fragt die Firewall beim ersten Start einer Sitzung, macOS nach dem
Zugriff auf Geräte im lokalen Netzwerk. Beides muss erlaubt sein.

## Was gilt

| Fall | Verhalten |
| --- | --- |
| Verschiedene Ebenen oder Eigenschaften | Beides bleibt erhalten |
| Dieselbe Eigenschaft | Die letzte Änderung gilt |
| Jemand löscht, was du bearbeitest | Deine Änderung wird mit einem Hinweis abgelehnt |
| Rückgängig | Nimmt nur eigene Schritte zurück. Was andere seitdem geändert haben, bleibt |
| Eine Ebene, die du angelegt hast und jemand anderes bearbeitet hat | Bleibt auch nach deinem Rückgängig stehen |
| Verbindung weg | Der Gast kann nichts ändern, verbindet sich zwei Minuten lang selbst neu und gleicht ab |
| Sitzung vorbei | Der Gast behält das Projekt als eigene, ungespeicherte Kopie. Haben Gäste etwas geändert, bietet die App dem Gastgeber „Stand vor der Sitzung wiederherstellen“ an |
| Gastgeber öffnet ein anderes Projekt | Die Sitzung endet |

Speichern, Import, Export, Ausdrücke, Analysen (Tracking, Szenenerkennung), KI-Änderungen
sowie Wackeln, Glätten, exponentielles Skalieren, aufgezeichnete Bewegungen, Zwischenformen von
Masken, 3D-Vorlagen und 3D-Modelle bleiben beim Gastgeber. Dasselbe gilt vorerst für die
Werkzeuge für Clips (Gruppen, Lücken schließen, Temporampen), für Ton, Farbkorrektur, fertige
Animationen und Looks. Vorschauauflösung, Auswahl, Abspielkopf und Zoom gehören jedem selbst.

## Sicherung

Vor jeder Sitzung legt der Gastgeber eine Kopie des Projekts an, auch von Ungespeichertem. Klappt
das nicht, startet die Sitzung nicht.

- Sie liegt bei den automatischen Sicherungen und heißt `<Projekt> before session N.ecproj`.
  Automatische Sicherungen verdrängen sie nie. Je Projekt bleiben die Kopien der letzten zehn
  Sitzungen.
- Das Angebot am Ende bleibt stehen, bis der Gastgeber es annimmt oder schließt. Danach und nach
  einem Neustart liegt die Kopie unter „Einstellungen“ → „Sicherungen“.
- Wiederherstellen verwirft alle Änderungen seit Beginn der Sitzung, auch die nach ihrem Ende.
  Wurde das Projekt seitdem gespeichert, fragt „Speichern“ nach einem neuen Speicherort und
  ersetzt die neuere Datei nicht.
- „Änderungen zurücknehmen“ geht auch für Personen, die schon weg sind, solange die Sitzung läuft.
  Erst ab 100 Personen oder 256 MiB Gelöschtem vergisst der Gastgeber einzelne davon.

## Medien

Medien kommen im Format von [Projekt übergeben](project-handover.md). Der Gast sieht das
Projekt sofort und die Medien, sobald sie da sind. Importiert der Gastgeber während der
Sitzung etwas, folgt nur die neue Datei. Nach einem Abbruch geht die Übertragung an
derselben Stelle weiter.

- Beim Gast liegen sie unter „Dokumente“ → `l8editor/Gemeinsam bearbeitet/<Projekt>` und
  bleiben dort, auch wenn er keine Kopie speichert. Die App löscht dort nichts.
- Der Gastgeber braucht vorübergehend so viel freien Platz, wie die Medien groß sind, der
  Gast das Doppelte.
- Was nicht weitergegeben werden darf oder fehlt, bleibt beim Gast als fehlend markiert.
  Mitgeschickt werden höchstens 60 Schriften.
- Ändert sich eine Mediendatei während der Sitzung auf der Festplatte, sehen Gäste die neue
  Fassung erst in der nächsten Sitzung.

## Aufbau

Der Gastgeber ist die einzige Wahrheit (`src-tauri/src/collab/`):

1. Ein Gast schickt den Befehl samt seiner Auswahl. Seine eigene Engine ändert nichts.
2. Die Engine des Gastgebers führt ihn mit Auswahl, Zwischenablage und Verlauf dieses
   Gasts aus (`desk.rs`) und danach wieder mit den eigenen weiter.
3. Ein eigener Thread berechnet, welche Ebenen und Einträge sich geändert haben
   (`delta.rs`), und schickt nur diese. Ein langsamer Gast bekommt mehrere Änderungen
   zusammengefasst, es staut sich nichts.
4. Nach anderthalb Sekunden Ruhe schickt der Gastgeber eine Prüfsumme. Passt sie beim Gast
   nicht, lädt er den Stand neu.

Jeder Teilnehmer hat beim Gastgeber einen eigenen Verlauf. Fremde Änderungen werden in
dessen ältere Stände eingerechnet (`overlay.rs`), deshalb bleibt das normale Rückgängig
unverändert.

Zeiger, Auswahl und Abspielkopf laufen getrennt vom Projekt, höchstens 30-mal je Sekunde. Sie
werden direkt am Element bewegt, React zeichnet dafür nichts neu.

## Sicherheit

- Der Code enthält Adresse, Anschluss, ein Geheimnis mit 40 Bit und eine Prüfziffer. SPAKE2
  (RFC 9382) macht daraus einen Schlüssel, ohne dass Mithören oder Ausprobieren ohne den
  Gastgeber möglich ist. Darüber läuft Noise `NNpsk0` mit X25519 und ChaCha20-Poly1305.
- Ein Code gilt zehn Minuten und verfällt, sobald jemand entfernt wird oder nur noch zusehen
  darf. Nach fünf falschen Versuchen ist ein Rechner für diesen Code gesperrt, nach tausend
  insgesamt gilt er nicht mehr. Zum Wiederverbinden dient ein eigener Schlüssel mit 256 Bit
  je Gast.
- Der Anschluss (38610 bis 38617) ist nur während einer Sitzung offen und nur im gewählten Netz.
- Gäste erreichen nur die feste Liste in `policy.rs`. Währenddessen hat die Engine keinen
  Zugriff auf Dateien, Import, Export, Skripte und Plug-ins. Danach wird geprüft, dass keine
  neuen Dateiverweise und keine Änderungen an Projekteinstellungen entstanden sind und dass
  sich das Ergebnis speichern lässt. App-Einstellungen des Gastgebers bleiben unberührt.
- Je Gast gelten 1 MiB pro Befehl, 400 Nachrichten und 8 MiB pro Sekunde, 32 offene Aufträge
  und drei Sekunden Rechenzeit pro Befehl. Der Gastgeber führt immer nur einen Gastauftrag aus
  und lässt dem Gast danach so lange Pause, wie der Auftrag gedauert hat.
- Das Projekt wächst durch Gäste höchstens auf 5000 Ebenen, 1000 je Komposition, und um 32 MiB,
  Medien nicht mitgezählt. Eine Ebene bleibt unter 4 MiB, verschachtelte Kompositionen ergeben
  zusammen höchstens 5000 Kopien.
- Ein Vorschaubild darf während einer Sitzung höchstens fünf Sekunden rechnen und nur begrenzt
  Speicher belegen. Sonst bricht die Vorschau mit einem Hinweis ab, statt das Programm zu
  blockieren. Vereinfacht wird nie: Ein Bild sieht genauso aus wie ohne Sitzung oder es fehlt.
  Das gilt auch beim Gast. Export und alles außerhalb einer Sitzung haben diese Grenzen nicht.
- Gäste sehen Dateinamen, nie Ordnerpfade oder Exportziele des Gastgebers.
- Nennt ein Gast eine Datei auf seinem Rechner, lehnt seine eigene App das ab, bevor etwas
  gesendet wird. Ein Gastauftrag schaltet beim Gastgeber nie eine Datei frei.

## Grenzen

- Nur im selben Netzwerk oder über ein eigenes VPN, das eine IPv4-Adresse vergibt. Ohne
  fremden Dienst lässt sich ein Rechner hinter einem Router nicht zuverlässig erreichen.
- Beide Seiten brauchen dieselbe App-Version.
- Projekte über 96 MiB, Medien nicht mitgezählt, lassen sich nicht gemeinsam bearbeiten.
- Ein Gast lädt das Projekt des Gastgebers. Es kann seinen Rechner genauso belasten wie eine
  fremde Projektdatei, deshalb nur Codes von Leuten annehmen, denen man vertraut.
- Wer bearbeiten darf, kann das Projekt so aufwendig machen, dass die Vorschau langsam wird.
  „Entfernen“ und „Änderungen zurücknehmen“ stellen den alten Stand wieder her.
- Hat jemand anderes dieselbe Eigenschaft nach dir geändert, fällt dein Schritt aus deinem Verlauf.
  „Rückgängig“ nimmt dann ohne Hinweis deinen Schritt davor zurück. „Wiederholen“ holt ihn zurück.
- Bilder, die ohne Sitzung mehrere Sekunden rechnen, erscheinen während einer Sitzung nicht.
- Zwei Personen, die Keyframes derselben Eigenschaft ändern, behalten beide ihre Keyframes,
  solange es verschiedene Zeitpunkte sind.
