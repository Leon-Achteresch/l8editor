# l8editor · Feature Research

Stand: 14.11.2026 · Zyklus 1 · zwei Rechercherunden · Konzept, keine Produktimplementierung.

**Entscheidung:** Erst verlässliche Übergabe und Ausgabe, dann Variantenproduktion. l8editor hat bereits viel Engine-Funktionalität; die Chance liegt in verständlichen Arbeitsabläufen über dieser Basis.

| Rang | Vorschlag | Warum jetzt | Evidenz / Einschränkung |
|---|---|---|---|
| 1 | Medien wiederfinden mit prüfbarer Zuordnung | Native Relink-Engine existiert, React-Dialog fehlt | Mehrere Beschwerden; keine neue Such-Engine nötig |
| 2 | Exportprüfung mit betroffener Komposition | Medien-/Font-/Ausgabeprüfungen zusammenführen | Reale Ausgabefehler; Prüfung garantiert keine visuelle Fehlerfreiheit |
| 3 | Datengebundene Textvarianten mit eingefrorenen Renderdaten | Essential Graphics + Render Queue weiterverwenden | Explizite Batch-Wünsche; Cavalry beherrscht Datenrendering schon |

[Backlog: 10 Kandidaten](backlog.md) · [Top-3-Spezifikation, Produktbefund und Prüfprotokoll](concepts.md) · [geprüfte Quellen und Gegenbelege](sources.md)

Mockups: [Medien](mockups/media-relink.html), [Exportprüfung](mockups/export-check.html), [Textvarianten](mockups/text-variants.html). Alle funktionieren eigenständig offline und enthalten ausschließlich erfundene Beispieldaten. „Testzustand“ wechselt Leer-, Lade-, Fehler- und Erfolgsfälle. Aktionen simulieren den Ablauf; sie lesen oder schreiben keine Produktdaten.

**Runde 2 hat geändert:** Pauschale Medienwarnungen wurden durch Verwendungskontext ersetzt; Relink wird als bestehende Engine-Fähigkeit mit neuer Oberfläche eingeordnet; Varianten werden auf Text + ein Seitenverhältnis begrenzt. Automatisches Reframing und „Render garantiert korrekt“ entfallen.

**Offen:** Keine l8editor-Nutzerinterviews, keine Zahlungsbereitschaft, keine Laufzeitprüfung der nativen Befehle. Alte Forenberichte belegen Probleme, keine heutigen Bugquoten. Nächster Fokus: fünf echte anonymisierte Übergabeabläufe und drei Variantenjobs auf Fehlertypen und Zeitverlust prüfen.

**Prüfung:** 3 offlinefähige Mockups, visuell bei 390/728/1440 px; 15 Szenariozustände und 3 Abläufe geprüft. Projekt- und isolierter Typecheck sowie 9 Control-Tests bestanden. Keine nativen Engine- oder vollständigen Accessibility-Tests.
