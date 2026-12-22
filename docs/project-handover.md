# Projekt übergeben

Ein Projekt wird als eine Datei `*.l8pack` weitergegeben, zum Beispiel bei
Krankheit oder Urlaub. Alles läuft lokal, ohne Server und ohne Konto.

## Übergeben

1. „Datei“ → „Projekt übergeben …“.
2. Übersicht prüfen: Größe, fehlende Dateien, Schriften ohne Weitergabe-Recht.
3. Stand und offene Punkte eintragen. Name und Ansprechpartner sind freiwillig.
4. „Speichern …“ wählen und die Datei weitergeben.

Der aktuelle Stand wird gepackt, auch wenn er noch nicht gespeichert ist. „Nur
benutzte Medien“ lässt Medien weg, die in keiner Komposition liegen.

## Annehmen

1. Paket doppelt anklicken, in die App ziehen oder mit „Öffnen …“ wählen.
2. Notiz lesen, Zielordner wählen.

Die App legt dort einen neuen Ordner mit dem Projektnamen an und öffnet das
Projekt. Gibt es den Ordner schon, entsteht daneben eine weitere Fassung
(`Film 2`). Vorhandene Dateien werden nie überschrieben. Zurückgeben geht genauso.

Die letzte Notiz liegt als `handover.json` im Projektordner und erscheint bei
jedem Öffnen.

## Was im Paket ist

- das Projekt mit allen Kompositionen, Texten und Untertiteln
- Medien, Bildfolgen, Proxys, LUTs und OCIO-Konfigurationen
- 3D-Modelle samt Texturen und Puffern
- benutzte Schriften, wenn ihre Einbettungsrechte (`fsType`) „installierbar“ oder
  „bearbeitbar“ sind; sie liegen im Projektordner unter `Schriften` und werden
  beim Öffnen geladen, nicht im System installiert

Nicht enthalten sind Schriften ohne dieses Recht und Dateien, die schon beim
Übergeben fehlen. Beide Seiten sehen sie in einer Liste. Das gilt auch für LUTs,
die eine OCIO-Konfiguration mit absolutem Pfad nennt.

Ist beim Empfänger schon eine Schrift mit gleichem Namen installiert, gilt die
installierte. Schriften, die nur ein Ausdruck setzt, werden nicht erkannt.

Ordnerpfade und Ausgabeziele werden aus dem Projekt entfernt. Der Inhalt der
Medien bleibt unverändert, also auch Metadaten wie der Aufnahmeort in Fotos.
Steht in einem Text, Kommentar oder Ausdruck noch der eigene Benutzerordner,
weist die Übersicht darauf hin.

## Format (Version 1)

Das Paket ist ein ZIP mit ZIP64-Feldern und ohne Kompression, im Notfall also mit
jedem Entpacker lesbar.

| Eintrag | Inhalt |
| --- | --- |
| `Medien/<Nr>/…` | Medien, je Quelle ein Ordner |
| `Schriften/<Nr>/…` | Schriftdateien |
| `project.ecproj` | Projekt mit Verweisen relativ zum Paket |
| `handover.json` | Format, Version, Notiz, Dateiliste mit Größe und SHA-256 |

Eine höhere `version` oder ein neueres Projektschema wird mit der Bitte um ein
Update abgelehnt. Unbekannte Felder derselben Version werden ignoriert.

## Sicherheit

Ein Paket gilt als fremde Eingabe (`src-tauri/src/handover/`):

- Namen: nur feste Ordner und bekannte Dateiendungen; kein `..`, keine absoluten
  Pfade, Laufwerke, Datenströme, Gerätenamen oder doppelten Namen.
- Container: nur die eigene, lückenlose Form. Ohne Kompression kann der Inhalt
  nie größer sein als das Paket; Zahl und Länge der Einträge sind begrenzt.
- Prüfsummen je Datei. Sie erkennen Schäden, belegen aber keinen Absender.
- Verweise im Projekt, die nicht auf eine Paketdatei zeigen, werden auf den
  Dateinamen gekürzt. So liest ein Paket keine anderen Dateien oder Freigaben.
- Entpackt wird in einen temporären Ordner, der erst am Ende umbenannt wird.
  Abbruch, Fehler und voller Datenträger hinterlassen nichts.
- OCIO-Konfigurationen und 3D-Modelle folgen nur lokalen Dateien oder solchen auf
  ihrer eigenen Freigabe. Netzwerkpfade werden auch in Textfeldern von Effekten
  gekürzt, und Ausdrücke können keine nennen.
- Nichts aus dem Paket wird ausgeführt. Ausdrücke laufen wie in jedem Projekt.
