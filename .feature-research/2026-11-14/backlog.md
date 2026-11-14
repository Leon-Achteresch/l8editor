# Backlog · ältere Kandidaten, aktuelle Auswahl in README

**Aktuelle Entscheidung: README, Runde 7.** F11 (Projektversion als Ausgabeplatzhalter) ist ein kleiner, konkret belegter Komfortkandidat. F12 (Vorlagen aktualisieren und Instanzwerte/Anschnitt erhalten) bleibt wegen älterer Fehlerbelege und größerem Umfang ein Prüfkandidat. Beide sind keine Implementierungsfreigabe; die folgenden Bewertungen/Spezifikationen sind historisch. F03 bleibt ein zusammengeführter, nachrangiger Serienkandidat; F01/F02 werden nicht hochgestuft.

- **F11:** S33 belegt manuelle Versionsplatzierung trotz AE-Namensvorlagen. l8editor hat Namensplatzhalter, relative Ausgabepfade und Kollisionsnummerierung bereits; neu wäre nur die separat verwendbare Projektversion. Kein neuer Snapshotmechanismus und kein allgemeines Archivsystem daraus ableiten.
- **F12:** S35/S36 belegen verbleibende Nacharbeit beim Aktualisieren geschnittener Grafikinstanzen. l8editor hat Essential-Overrides und importierte Vorlagenkopien; ein Aktualisieren bestehender Instanzen wurde im gelesenen Importpfad nicht gefunden. Aktuellen Status und stabile Übernahme bei geänderten Parametern zuerst klären; Cavalry-Referenzen und Premières vorhandenes Ersetzen begrenzen die Neuheit.

Keine Implementierungsfreigabe. Bewertungen sind Produkturteil, keine Messwerte: Nutzen/Evidenz/Differenzierung jeweils 1–5; Aufwand S/M/L relativ im vorhandenen Stack, keine Stundenversprechen. Priorität berücksichtigt Datenverlust und vorhandene Grundlagen stärker als Neuigkeitswert. Evidenz 5 wäre aktuelle eigene Reproduktion plus unabhängige Bestätigung; kein Kandidat erreicht sie.

| Rang / ID | Problem → Vorschlag | Nutzen / Evidenz / Diff. | Aufwand | Vorhanden / tatsächliches Delta | Risiko, Abhängigkeit / Entscheidung |
|---|---|---|---|---|---|
| 1 · F01 | Medien beim Rechnerwechsel unauffindbar → Zuordnungsvorschau mit Kandidaten, Verwendung und atomarem Anwenden | 5 / 4 / 2 | M–L | `cmd/relink.rs`: Suche, dryRun, Kompatibilität und Undo schon da; `ProjectWorkspace` ohne Relink-Ablauf, Dialogresolver deckt ihn nicht ab | Ergebnisse gelangen heute nicht vollständig durch `l8.editorUpdate`; Query-/Job-Adapter nötig. Keine unsichere Autozuordnung. **Top 3** · S01/S02/S03 |
| 2 · F02 | Render erst nach langer Laufzeit kaputt → revisionsgebundene Exportprüfung mit genauen Fundstellen | 5 / 3 / 3 | M–L | `file.findMissing`, `file.checkOutput`, `footage.check`, `expr.errors` existieren; Exportvalidierung deckt Einstellungen, keine zusammengefasste Abhängigkeitsprüfung ab | Comp-/Zeitabhängigkeiten nicht einfach aus Projektinventar ableiten; falsche Sicherheit vermeiden. **Top 3** · S02/S07/S12 |
| 3 · F03 | Wiederholte Textänderungen/CSV-Render mit falschem Stand → Textvarianten prüfen und als feste Renderstände übergeben | 4 / 3 / 2 | L | Essential Graphics, Daten-Footage, Projekt-Snapshots und Queue existieren; keine Variantenmatrix im React-Editor gefunden | Job-Snapshots pro Zeile und stabile Zuordnung zentral; keine Live-CSV beim Rendern. **Top 3, zunächst Discovery** · S04/S05/S06, D02/D03 |
| 4 · F04 | Projektdatei mit vollständigem Paket verwechselt → überprüfbares Übergabepaket mit Bericht über nicht eingebettete Abhängigkeiten | 4 / 4 / 2 | M | `file.collectFiles` existiert, schreibt Projektkopie und Medien; UI-Ergebnis/Verifikation fehlen | Erst nach F01; Kopierfehler, Bildsequenzen, Namenskollisionen, Fonts und Plug-ins ehrlich ausweisen. Nicht denselben Dialog ein zweites Mal bauen. S01/S02/D01 |
| 5 · F05 | Nach kreativer Sackgasse kein passender Stand → benannte lokale Meilensteine mit „als Kopie öffnen“ | 4 / 2 / 2 | M | Autosave, Crash-Recovery, `file.incrementAndSave`, Workspace-Checkpoint existieren; kein benannter browsebarer Verlauf im React-Editor gefunden | Speicherwachstum, Medienstand ≠ Projektstand. Kein Git für Videodateien versprechen. S11, S08 |
| 6 · F06 | Fehlende Datei unklar relevant → „Verwendet in …“ im bestehenden Projektpanel | 3 / 3 / 2 | S–M | Ordner-/Namenssuche da, Nutzungssuche nicht gefunden; Engine-Referenzgraph kann Grundlage sein | Gemeinsamer Resolver mit F01/F02; keine automatische Bereinigung. Versteckte/Expression-Referenzen als unsicher kennzeichnen. S03/S01 |
| 7 · F07 | Projektöffnung verändert Inhalt unbemerkt → lesbarer Öffnungs-/Migrationsbericht mit unveränderter Originalkopie | 4 / 2 / 2 | M–L | Schema-/Roundtrip-Tests vorhanden; kein expliziter Reparatur-Vorher/Nachher-Bericht gefunden | Aktueller Kdenlive-Einzelfall ist keine l8editor-Reproduktion. Nur Migrationen/Importe, keine neue globale Versionsverwaltung. S08 |
| 8 · F08 | Proxyjob unsichtbar oder falsche Quelle im Export → Herkunft und Jobstatus am Medium | 3 / 1 / 1 | M | Engine `cmd/proxy.rs` und Renderoption `proxyUse` existieren; Vorschauauflösung ebenfalls bereits vorhanden | S09 extrem alt. Erst eigene Performancejobs messen; nicht als neue Proxy-Engine oder zweites Playbackpanel. S09, S01 |
| 9 · F09 | Webexport verliert Merkmale → Lottie-Kompatibilitätsbericht vor Ausgabe mit betroffenen Ebenen | 3 / 2 / 2 | M | Engine `cmd/lottie.rs` liefert `warnings`; kein entsprechender React-Bericht gefunden | Report statt neuem Exportformat; Vergleich mit echtem Zielplayer erforderlich. S10 enthält korrigierte Annahmen. S10 |
| 10 · F10 | Cloud-Revision konkurriert mit Offline-Änderung → beide Stände sichern, bewusst als Kopie öffnen | 5 / 1 / 2 | M–L | `docs/convex-local-first.md`: Konflikt wird als Fehler gemeldet, kein Auflösungs-UI. Backend-Revisionsschutz und lokale Queue existieren | **Technisch wichtig, Marktevidenz offen.** Kein Merge/Realtime-Collab; Zugriff und Kontoisolation erhalten. Keine passende externe Primärbeschwerde in Runde 1/2 bestätigt. |

## Ausgesiebt / zusammengelegt

- „Automatisches Speichern“, „Befehlspalette“, „Effektfavoriten“, „Render Queue“, „Tracking“, „Vorlagenbibliothek“: bereits vorhanden.
- „Neu: Collect/Relink/Proxies/Lottie“: Engine besitzt dies bereits. Nur nachgewiesene UI-/Workflow-Lücken bleiben oben.
- „Alle Sprach- und Seitenverhältnisse automatisch gestalten“: S06 widerspricht einem kleinen generischen MVP. Für F03 ein Format, Textwerte und explizites Ablehnen von Überlauf.
- AI-Generatoren, Transkription und Marketplace: in dieser Stichprobe nicht stärker belegt als die priorisierten Zuverlässigkeitsaufgaben.
- F01/F04/F06 teilen einen Medienbefund und dieselbe Navigation; F02 verlinkt dorthin. Keine drei konkurrierenden Medienmanager.

## Entscheidungstore

1. F01: zehn synthetische Projektpakete (doppelte Namen, Sequenzlücken, geänderte Metadaten, verschobene Wurzel, Abbruch). Pro Vorschlag nachvollziehbarer Grund, kein falsches stilles Matching.
2. F02: bekannte Defekte in ausgewählter Komposition gezielt einstreuen; Warnpräzision und Abdeckung testen. Ungeprüfte Zeitpunkte sichtbar ausweisen.
3. F03: drei vorhandene Agentur-/Inhouse-Vorlagen mit mindestens zehn Textzeilen; prüfen, ob Daten einfrieren tatsächlich den entscheidenden Fehler verhindert. Ohne wiederholten Bedarf nicht implementieren.
4. F10: mit tatsächlichem Zwei-Geräte-Verhalten nachziehen, wenn Nutzungsmuster bestätigt sind. Kein automatisches Überschreiben des anderen Standes.
