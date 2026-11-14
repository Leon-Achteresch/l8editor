# l8editor · Feature Research

14.11.2026 · Runde 4 · nur Recherche, keine Medien geöffnet oder Laufzeittests. Ältere Artefakte bleiben erhalten.

1. **Seriengrafiken aus Tabellen befüllen.** Name und Funktion auf zwei Textparameter abbilden und lange Einträge markieren, statt rund 100 Bauchbinden einzeln zu bearbeiten. Ein konkreter Auftrag bestätigt diesen kleinen Umfang; Sportserien brauchen zusätzlich Logo-/Dropdownwerte, die Engine unterstützt diese Parametertypen bereits. [100 Bauchbinden](https://www.reddit.com/r/AfterEffects/comments/1qsdwml/excel_spreadsheet_for_lower_thirds/) · [Sportserie mit vorhandener Lösung](https://www.reddit.com/r/AfterEffects/comments/1x0t5kt/possible_to_drive_sports_team_matchup_graphics/)

2. **Relink-Entscheidungen nachvollziehbar machen.** Herkunft und Ersatzdatei vor dem Verknüpfen bestätigen, damit wiederholte Kameranamen nicht zum falschen Inhalt führen. Dieser Bedarf ist belegt; ein aktueller Originalfall mit nachweislich gleichen Werten in **allen** von l8editor geprüften Metadaten wurde jedoch nicht gefunden, weshalb eine neue Fingerprint-Suche vorerst nicht begründet ist. [Belegter Namenskonflikt](https://community.adobe.com/bug-reports-728/p-major-issues-with-link-media-1331808)

3. **Gespeicherte Sequenzdateien erneut auf Vollständigkeit prüfen.** Nachträglich fehlende Einzelbilder getrennt von absichtlichen Nummernlücken melden, statt nur „Medium erreichbar“ zu bestätigen. Der Code zeigt diese Prüflücke; der passende direkte Löschfall ist historisch und wurde vor erneutem Import beschrieben, aktuelle Nachfrage speziell für diesen Ablauf bleibt offen. [Historischer Originalfall](https://creativecow.net/forums/thread/importing-an-image-sequence/)

**Neue Gegenbelege:** Der Sportautor löst seinen Auftrag bereits mit Expressions und duplizierten Kompositionen. „Alle Metadaten korrekt“ im Titel eines Relink-Berichts bedeutet nicht identische Kandidaten: der Text nennt unterschiedliche Tape-Namen/Timecodes. CSV-Daten, Projektsnapshots und Import-Lückenmeldungen existieren bereits; keine davon ist hier eine neue Erfindung.

**Nächster Fokus:** Belege für eingesparte manuelle Arbeit bei zweizeiligen Seriengrafiken und Grenzfälle langer Namen verdichten. Die speziellen Relink-/Dateilöschkonstellationen erst bei neuer Primärevidenz höher priorisieren.

[Quellen und kurze Codegegenprüfung](sources.md#runde-4--konkrete-grenzfälle-und-parameter) · [Backlog](backlog.md). Nur Dokumentationsdiff geprüft; keine UI-, Produkt-, Build- oder Rusttests.
