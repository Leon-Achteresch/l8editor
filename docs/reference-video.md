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
   Auswertungen dienen nur dem Vergleich und werden beim nächsten Anhängen wiederholt.
6. `src/features/ai-chat/reference/lib/reference-message.ts` ergänzt die gewählte Nähe
   (frei, nah am Stil, genau), die Zahl der Varianten und die Regeln für die Umsetzung.
7. `suggestions.rs` nennt zu den gemessenen Bewegungen passende Vorlagen für `motion.apply`
   samt Beschleunigung. Die KI muss sie nicht suchen.
8. `compare_style` misst die fertige Komposition mit derselben Auswertung (`measures.rs`) und
   nennt Abweichungen mit Abhilfe, dazu einen Kontaktbogen der Komposition.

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

`compare_style` prüft dieselben neun Messwerte und nennt „Ruhe“ dort „Bewegte Zeit“. Ist die
Vorlage ein Standbild, zählen nur Seitenverhältnis, Helligkeit, Sättigung und Grundfläche.

## Ergebnis mit 14 Vorlagen

Zwei Runden am 23.12.2026, Claude bediente dabei die Werkzeuge des Chats und baute je
Vorlage eine Komposition mit eigenem Inhalt. Gerendert wurde mit dem Export der App. Beide
Runden misst dasselbe unveränderte Programm mit denselben Grenzen. „Messung“ zählt die neun
gemessenen Werte.

| Vorlage | Art | Runde 1 | Runde 2 | Offen in Runde 2 |
|---|---|---|---|---|
| Cautiva 2 tipografia kinetica | kinetische Typografie | 9 | 9 | |
| Galaxy Watch4 (Werbespot) | Produktvideo | 9 | 9 | |
| MotionGraphicsAnimation | Erklärvideo, flache Formen | 9 | 9 | |
| Trick or Treat | kinetische Typografie | 8 | 9 | |
| 36 Days of Animated Type | flache Formen | 8 | 9 | |
| TubeTrailer Intro | Logo-Intro | 8 | 9 | |
| Vinheta TV UMC | Logo mit 3D-Look | 8 | 9 | |
| rC3 NOW/HERE | Eventvideo mit 3D-Look | 8 | 9 | |
| How Much Sleep Do We Need | gezeichnete Infografik | 8 | 9 | |
| Chase Manhattan Bank Logo | ruhig, minimalistisch | 7 | 9 | |
| Cathodic Protection Test Station | Infografik mit Text | 7 | 8 | Beschleunigung |
| Bunte Kleckse | abstrakte Schleife | 7 | 9 | |
| 2D Intro 60fps | Intro, schnelle Formen | 6 | 9 | |
| Sushi Monsters 37 | Hochformat 9:16, Realfilm | 6 | 9 | |

Alle neun Werte erfüllen damit 13 von 14 statt drei. Sieben davon stimmten schon im ersten
Entwurf. Die anderen sechs brauchten Korrekturen oder neue Entwürfe in bis zu sechs Anläufen,
teils also mehr, als der Chat in einer Antwort vorsieht. Die Infografik hat in 60 s nur
zwei Umschaltungen, deren Beschleunigung sich kaum bestimmen lässt.

### Gegenprobe mit einem fremden Modell

Zwei Videos, die in keiner Runde vorkamen, baute Claude Sonnet ohne Kenntnis der Messung und
des Quelltexts. Es bekam nur Grundanweisung, Auftrag, Kontaktbogen und Werkzeuge des Chats,
für jeden Lauf in einem neuen Gespräch. Gemessen wurde wieder mit dem unveränderten Programm.

| Video | Regeln | Messung | Prüfungen im Lauf | Kosten |
|---|---|---|---|---|
| Wikipedia Preview, Erklärvideo quer | Runde 1 | 9 von 9 | keine Messung | 54 ct |
| Wikipedia Preview, Erklärvideo quer | Runde 2, erster Stand | 8 von 9 | 8, 8, 8 | 26 ct |
| Wikipedia Preview, Erklärvideo quer | Runde 2, zweiter Stand | 8 von 9, nur `compare_style` | 6, 7, 7, 8, 8 | 73 ct |
| Wikipedia Preview, Erklärvideo quer | Runde 2, Endstand | 9 von 9 | 8, 8, 9 | 19 ct |
| WikiScholar 2027, Werbevideo hochkant | Runde 2, erster Stand | 8 von 9 | 9, 8, 7, 7 | 38 ct |
| WikiScholar 2027, Werbevideo hochkant | Runde 2, Endstand | 9 von 9 | 8, 9, 9 | 24 ct |

Nur der jeweils erste Lauf war völlig unbeeinflusst: Aus den Rückmeldungen dieser Läufe
entstanden die Hinweise zu Schnitt, Textposition, `layerOffset`, Dauer und Null-Objekten; dass
Positionen dort relativ zählen, kam erst nach dem letzten Lauf dazu. Die Läufe streuen stark, und auch mit den Regeln aus Runde 1 erreichte ein Lauf neun Werte. Belegt
ist damit, dass die Regeln auf fremde Videos übertragbar sind und ein Modell mit wenigen
Schritten ans Ziel kommt, nicht wie oft das gelingt. Der zweite Stand kostete so viel, weil ein
Skript des Modells die Zeiten verschob und es fast alles neu schrieb.

### Ursachen

In Runde 1 fehlte am häufigsten die Beschleunigung (6 Vorlagen), dann typische Dauer (4),
Ruhe und Zahl der Animationen (je 3) und Schnitt (2). Dahinter stand dieselbe Ursache: Das
Profil misst zusammenhängende Bewegung im ganzen Bild, die KI setzte einzelne Keyframes und
sah nie, was daraus wurde.

- Das Profil nennt jetzt Zielwerte samt Schnittabstand, jede Phase mit Anfang und Dauer und zur
  Bewegung passende Werte für `ease` und `duration`.
- Die Regeln erklären, was eine Phase ist und welche Bewegung als Ruhe zählt.
- Phasen unter 0,2 s sind meist harte Umschaltungen. Das Profil sagt das, statt sie
  „gleichförmig“ zu nennen.
- `compare_style` ersetzt die zwei Prüfbilder. Fehlende Ebenen zeigt nur der Kontaktbogen, nicht
  die Messwerte.

Bekannte Grenzen: Realfilm lässt sich mit Formen und Text nur im Aufbau, in den Farben und im
Schnitt nachempfinden. Die Messung sieht Bewegung und Farbe, nicht Schönheit; deshalb gehört
der Kontaktbogen zum Vergleich.

### Kosten je Anfrage

Berechnet für Claude Sonnet 5.6 (Eingabe 2 $, Ausgabe 10 $, Cache schreiben 2,50 $ und lesen
0,10 $ je Million Tokens) aus den Aufträgen und Werkzeugaufrufen beider Runden, 3,2 Zeichen
je Token. Denk-Tokens fehlen in beiden Spalten.

| Mittel über 14 Vorlagen | Runde 1 | Runde 2 |
|---|---|---|
| Auftrag mit Stilprofil und Kontaktbogen | 1616 Tokens | rund 1750 Tokens |
| Ausgabe | 6165 Tokens | 3989 Tokens |
| Schritte | 7,5 | 5,8 |
| Kosten | 13,0 ct | 10,0 ct |

Runde 1 ist ohne Nachbessern gerechnet, Runde 2 mit allen Vergleichen und Korrekturen der
gezeigten Fassung, aber ohne verworfene Entwürfe. Billiger wird es, weil ein `motion.apply`
mehrere Keyframe-Aufrufe ersetzt. Ein Modell, das Befehle erst nachschlägt, braucht mehr: siehe
Gegenprobe.

Quellen: Wikimedia Commons (Trick or Treat, Cautiva 2, 36 Days, 2D Intro: CC BY 3.0;
MotionGraphicsAnimation: CC BY-SA 4.0; Chase-Logo: gemeinfrei) und Internet Archive
(`youtube-da_Qz9pVChA`, `youtube-pf0XMfS8NLs`: CC BY 3.0; `VINHETATVUMC`: CC BY-SA 3.0;
`tube-trailer-intro-full-hd-1080p-high-fr-60`: CC0; `sushimonsters_shorts_37`,
`cathodic-protection-test-station-iso-15589-wiring-guide`: CC BY 4.0; `085002`: CC BY-SA 4.0;
`HowMuchSleepDoWeReallyNeedRecommendedSleepTimeForEveryAge`: gemeinfrei). Gegenprobe:
Wikimedia Commons (Wikipedia Preview: CC BY-SA 4.0; WikiScholar 2027: CC BY 4.0). Die Dateien
liegen nicht im Repository.

## Selbst nachmessen

Die ignorierten Tests in `reference/lab_tests.rs` werten einen Ordner aus und vergleichen
gleichnamige Ergebnisse; ihre Variablen stehen im jeweiligen `ignore`-Text.
`ai/cli/lab_tests.rs` bietet einem Modell außerhalb der App die Werkzeuge des Chats an: Die
Zugangsdaten liegen danach in `L8_REFERENCE_HOST`, `lab_export` nimmt die Angaben von
`renderQueue.export`, `lab_stop` beendet den Lauf.

## Dauer

Debug-Build auf einem i9-12900 mit anderer Last, höchstens 60 s je Video.

| Datei | Dauer der Auswertung |
|---|---|
| 1080p VP9, 60 s mit 30 Bildern/s | 42 s |
| 1080p VP8, 8 s mit 60 Bildern/s | 21 s |
| 1080p VP9, 60 s flache Formen | 23 s |
| 4K H.264, 10 s | 8 s |
| 720p H.264, 15 bis 60 s | 3 bis 8 s |

Fast die ganze Zeit braucht das Dekodieren, nicht die Messung.

## Randfälle

| Fall | Verhalten |
|---|---|
| leere Datei, Text mit Endung `.mp4` | „Die Datei enthält kein lesbares Video.“ |
| Cinepak, FFV1 | Meldung nennt Codec und Ursache |
| beschädigtes Ende, abgebrochener Download | lesbarer Anfang wird ausgewertet |
| MPEG-2, HEVC, ProRes, GIF | wird gelesen |
| ein Bild, Standbild als Video, 0,1 s | ein Einzelbild, keine erfundene Bewegung |
| 45 Minuten | die ersten 60 s, danach frei wählbares Fenster |
| variable oder fehlende Bildrate | Messung nach Zeit, Profil nennt keine falsche Rate |
| Abbruch | endet nach dem laufenden Bild, vorige Vorlage bleibt |
| Modell ohne Bilder, „Bilder mitsenden“ aus | Stilprofil allein |
| Vorlage nicht mehr im Zwischenspeicher, unbekannte Komposition | `compare_style` sagt, was stattdessen geht |

## Evals

`tests/agent-evals/tasks/51` bis `53` spielen die drei Nähen ohne Bilder durch: nah am Stil,
frei mit zwei Varianten, genau, jeweils mit `compare_style` am Ende. Ihre Profile und die
Messwerte in `tests/agent-evals/references/` stammen von eigenen Filmen.
