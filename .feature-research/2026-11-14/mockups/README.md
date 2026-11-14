# Isolierte L8-Konzepte

`media-relink.html`, `export-check.html` und `text-variants.html` direkt im Browser öffnen. Kein Server, Netzwerk oder Backend erforderlich. Jede Datei enthält alle drei kleinen Konzeptmodule, wählt aber genau eine Oberfläche über `data-concept`. Dadurch sind die Dateien eigenständig und der Bundle-/Prüfpfad bleibt gemeinsam.

Fünf Testzustände pro Konzept. Normale Abläufe sind anklickbar: Medienkandidat bestätigen/anwenden/rückgängig, Exportblocker beheben/Prüfstand invalidieren, Text korrigieren oder eine Zeile ausschließen. Ladestatus endet bewusst per Demo-Aktion, nicht per fingierter Backend-Antwort oder Timer.

Die Oberflächen verwenden die tatsächlichen `Button`-/`Input`-Komponenten aus dem Repository; Tailwind, React und der Inter-Font sind eingebettet. Die Quelldateien importieren keine Produktstores, IPC oder Sync. Es sind **keine** echten Picker, Dateiscans, Fontprüfungen, CSV-Parser oder Renderer implementiert. Die Zeichenregel bei Textvarianten dient allein dem Interaktionstest.

Reproduzieren vom Projektstamm:

```sh
bun .feature-research/2026-11-14/mockups/build.mjs
node .feature-research/2026-11-14/mockups/verify.mjs
bunx tsc --project .feature-research/2026-11-14/mockups/tsconfig.json --noEmit
```

Der Build verwendet ausschließlich bereits installierte Pakete. `verification.json` dokumentiert sechs bestandene Gruppen: 15 Szenariozustände und drei Nutzerabläufe. Visuelle Prüfungen erfolgten mit html_preview und review_design bei 390, 728 und 1440 px; die fertigen Konzepte werden mit html_render im Thread gezeigt. Der schmale Zustand ist eine Konzeptansicht, kein Versprechen einer mobilen Desktop-Engine.
