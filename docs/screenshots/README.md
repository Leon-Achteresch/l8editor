# Prüfbelege

12 Tests für Renderqueue und Pfadplanung sowie `bun run typecheck` bestanden. Produktionsbuild mit ausdrücklich synthetischer öffentlicher Convex-/Appwrite-Konfiguration bestanden; dies prüft keine Anmeldung oder Live-Integration. `queue-destinations.png` zeigt die echte RenderQueuePanel-Komponente in `tests/browser/render-queue.html` mit synthetischen Queuejobs und lokaler Bridgefixture. Kein nativer Export oder Dateizugriff ausgeführt.

## Mediennutzung · F06

`project-usage.png` (hell, 320 px Panel) und `project-usage-narrow-dark.png` (dunkel, 260 px Panel) zeigen die echte `ProjectWorkspace`-Komponente über `tests/browser/project-usage.html`. Geprüft: Zählerausrichtung einschließlich Null und drei Stellen, Ellipse langer Namen, Ordner und unbekannte Zahlen ohne Zähler sowie keine horizontale Überlagerung. Die Daten und die Thumbnail-Bridge sind synthetisch; dies ist kein Screenshot eines geöffneten nativen Projekts. Die direkte Enginezählung einschließlich Quellwechsel und Undo wird separat durch den nativen `editor_state::tests`-Integrationstest geprüft.
