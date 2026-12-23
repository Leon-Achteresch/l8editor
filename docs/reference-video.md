# Stilvorlage im KI-Chat

Ein Video oder Bild an den Chat hängen und sagen: „Mach das in dem Stil.“ l8editor
wertet die Datei auf dem Gerät aus. An das Modell gehen ein Stilprofil als Text und
ein Kontaktbogen mit wenigen Einzelbildern, nie das Video und nie der Dateiname.

## Ablauf

1. `src-tauri/src/reference/` liest höchstens 60 s des gewählten Ausschnitts mit bis
   zu 30 Bildern/s und bricht nach 45 s Rechenzeit mit dem bis dahin Gelesenen ab. Der
   Regler verschiebt bei längeren Videos ein Fenster von 60 s.
2. Je Bild misst `sample.rs` Änderung, Bewegungsrichtung, Größenänderung, Drehung,
   Helligkeit, Farbe, Fläche und Schriftanteil. `shots.rs` findet Schnitte mit derselben
   Erkennung wie „Szenen erkennen“ (`l8engine_raster::cuts`) und zusätzlich Sprünge der
   Grundfarbe, weil flache Szenen oft gleich hell sind.
3. `events.rs` fasst Bewegung zu Animationen zusammen (Dauer, Pause, Beschleunigung,
   Staffelung, Nachfedern), `music.rs` schätzt den Takt, `profile.rs` schreibt den Text.
4. `key_images.rs` wählt möglichst verschiedene ruhige Bilder und drei Bilder einer
   typischen Bewegung. `sheet.rs` setzt sie zu einem Kontaktbogen zusammen.
5. Das Ergebnis liegt unter `references/` im App-Datenordner, höchstens 40 Einträge.
   Ändert sich die Datei oder der Ausschnitt, wird neu ausgewertet. Vorzeitig beendete
   Auswertungen werden nicht gespeichert.
6. `src/features/ai-chat/reference/lib/reference-message.ts` ergänzt die gewählte Nähe
   (frei, nah am Stil, genau), die Zahl der Varianten und die Regeln für die Umsetzung.

Lehnt ein Modell über die OpenAI-Schnittstelle die Bilder ab, fragt l8editor einmal ohne
Bilder nach, sagt das im Chat und merkt es sich bis zum Neustart. Das Stilprofil allein
reicht für die Umsetzung.

## Grenze für Bilder

Gemessen am 22.12.2026 mit Claude Sonnet 5.5 (2 $ je Million Eingabe-Tokens) und einem
60-Sekunden-Video. Die Antwortzeit lag bei jeder Größe zwischen 2,8 und 3,3 s.

| Bilder | Kante | Bogen | Tokens | Kosten | Was das Modell zusätzlich erkannte |
|---|---|---|---|---|---|
| 4 | 256 px | 518 × 294 | 213 | 0,04 ct | Grundstil; Tippeffekt und Schlussbild fehlen |
| 9 | 192 px | 588 × 336 | 257 | 0,05 ct | Schlussbild, Schriftart ungenau |
| 9 | 256 px | 780 × 444 | 453 | 0,09 ct | Aufbau, Schriftart, Schlussbild |
| 16 | 256 px | 1042 × 594 | 841 | 0,17 ct | Glitch, Ablauf des Anfangs |
| 9 | 384 px | 1164 × 660 | 1011 | 0,20 ct | Tippeffekt |
| 16 | 384 px | 1554 × 882 | 1796 | 0,36 ct | nichts Wesentliches mehr |

Festgelegt: 9 Bilder mit 256 px für „frei“ und „nah am Stil“, 16 Bilder mit 256 px für
„genau“. Mehr Kantenlänge kostet mehr als mehr Bilder und bringt weniger.

## Prüfkriterien

Vor dem ersten Durchlauf festgelegt. Das gerenderte Ergebnis läuft durch dieselbe
Auswertung wie die Vorlage; die Werte der Gruppe „Messung“ werden verglichen.

| Kriterium | „nah am Stil“ bestanden, wenn |
|---|---|
| Format | gleiches Seitenverhältnis, höchstens so lang wie der Ausschnitt |
| Tempo (Messung) | Animationen je Sekunde und typische Dauer weichen höchstens 40 % ab |
| Ruhe (Messung) | Anteil bewegter Zeit weicht höchstens 25 Punkte ab |
| Schnitt (Messung) | mittlere Einstellung weicht höchstens 40 % ab, oder beide ohne Schnitt |
| Beschleunigung (Messung) | häufigste Art der Vorlage ist im Ergebnis unter den ersten zwei |
| Farbe (Messung) | gleiche Stufe bei Helligkeit und Sättigung, ähnlicher Anteil der Grundfläche |
| Form (Sicht) | Formensprache, Dichte und Schriftwirkung im Kontaktbogen wiederzuerkennen |
| Eigenständig (Sicht) | keine Texte, Logos oder Figuren der Vorlage |
| Bearbeitbar | nur Text-, Form- und Flächenebenen mit Keyframes, kein eingefügtes Bild |
| Handwerk (Sicht) | Schrift lesbar, nichts ungewollt abgeschnitten oder überlagert |
