# l8editor · Feature Research

14.11.2026 · Runde 3 · nur Recherche. Frühere Artefakte bleiben unverändert erhalten.

1. **Gleichnamige Medien sicher zuordnen.** Herkunft, Suchordner und Ersatzinhalt vor dem Verknüpfen prüfen, damit nach einem Laufwerkswechsel nicht der falsche Clip eingesetzt wird. Konkrete Premiere-/Resolve-Berichte stärken den Bedarf; die Relink-Engine samt Metadatenvergleich existiert bereits, neu wäre der nachvollziehbare Ablauf. [Premiere, 2025/2026](https://community.adobe.com/bug-reports-728/p-major-issues-with-link-media-1331808) · [Resolve](https://www.reddit.com/r/davinciresolve/comments/1qf7i9d/relink_different_media_with_same_names/)

2. **Sequenzlücken vor Ausgabe genau melden.** Fehlende Bildnummern und nachträglich verschwundene Dateien zeigen; absichtlich ausgedünnte Vorschauen dürfen nicht pauschal blockiert werden. Ein AE-Wunsch von August 2026 bestätigt diesen Sonderfall; l8editor meldet Lücken beim Import bereits, seine allgemeine Medienprüfung bestätigt aber keine vollständige Sequenz. [Originalwunsch](https://community.adobe.com/feature-requests-530/ignore-missing-frames-1638298)

3. **Tabellenzeilen auf Vorlagenparameter abbilden.** Text und ausgewählte Vorlagenwerte pro Zeile zu prüfbaren Ausgaben machen, statt jede Fassung manuell einzustellen. Ein aktueller Job umfasst über 140 Basketballgrafiken; Text allein reicht dort nicht, und bestehende Konkurrenzwerkzeuge begrenzen die Differenzierung. [Konkreter Auftrag](https://www.reddit.com/r/AfterEffects/comments/1x0t5kt/possible_to_drive_sports_team_matchup_graphics/)

**Widerlegt/eingegrenzt:** „CSV einfrieren“ ist kein neues Kernfeature: l8editor speichert Datentext im Projekt und nutzt einen Projektsnapshot laufender Renderaufträge. Eine Dateiprüfung verhindert keine Decoder-/Cachefehler. Zusätzliche Sammelkopien können Archive unnötig verdoppeln (S20).

**Offen / nächster Fokus:** Falsche Kandidaten trotz gleicher Metadaten und nach Import gelöschte Sequenzbilder genauer gegenprüfen; benötigte Variantenparameter klären. Keine Nutzerinterviews oder Laufzeitbelege für l8editor.

[Neue Quellen und Codegegenprüfung](sources.md#runde-3--gezielte-gegenprüfung) · [älterer Backlog mit Aktualisierung](backlog.md). Nur Dokumentationsdiff geprüft; keine Produkt-, UI-, Build- oder Rusttests ausgeführt.
