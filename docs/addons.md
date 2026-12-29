# Add-ons für Kurzvideos

Ein Add-on macht aus wenigen Eingaben eine fertige Animation für Instagram,
TikTok und YouTube Shorts. Das Ergebnis sind normale, bearbeitbare Ebenen in
einer eigenen Komposition. Oberfläche, MCP-Zugang und KI-Agent benutzen dieselben
Befehle.

## Befehle

| Befehl | Zweck |
|---|---|
| `addon.list` | Suchen (`search`, deutsch oder englisch), nach `category` filtern, mit `id` alle Felder samt Grenzen und Vorgaben |
| `addon.create` | Einfügen: `id`, `values`, `at` (Start in Sekunden), `extend` (zu kurzes Video verlängern) |
| `addon.update` | Vorhandenes ändern: `layer` oder `comp` und nur die geänderten `values` |
| `addon.read` | Gespeicherte Werte lesen, mit `id` Vorschläge aus dem Projekt (Untertitel, Bilder) |

Fehlende Felder nehmen die Vorgaben. Unbekannte Felder und ungültige Werte
lehnt die Engine mit einem Satz ab, der die erlaubten Werte nennt.

## Verhalten

- `format: "fit"` setzt das Add-on in das offene Video, in dessen Größe und
  Bildrate. `9:16`, `4:5`, `1:1` und `16:9` legen ein neues Video an.
- Alles Wichtige bleibt in den sicheren Rändern (`safe_area` in
  `cmd/addons/stage.rs`), damit Knöpfe und Texte der Apps nichts verdecken.
- Einfügen und Ändern sind je ein Undo-Schritt.
- Die Einstellungen stehen in der Komposition (`Comp::addon`) und damit in der
  Projektdatei. „Anpassen“ im Inspector öffnet sie wieder.
- Beim Ändern baut die Engine die Ebenen neu. Hat jemand sie vorher von Hand
  geändert, weist der Dialog darauf hin.
- Ein duplizierter Baustein bleibt mit dem Original verbunden, bis man ihn über seine
  Ebene ändert. Dann bekommt er eine eigene Komposition. Zerschnittene Ebenen
  bleiben ein Add-on.
- Liegt ein Add-on in einem Video, steht sein Format fest. Ändert sich die Größe des
  Videos, passt es sich beim nächsten Übernehmen an.
  Beim Umwandeln eines Videos in ein anderes Format (`comp.reframe`) werden Add-ons
  neu gebaut statt beschnitten, solange sie niemand von Hand geändert oder verschoben hat.
- Karaoke blendet nur die Untertitel aus, die es übernimmt. Wird das Video durch ein
  Add-on länger, wachsen Hintergründe, Kameras und der Fortschrittsbalken mit.
- Ausrichten an Musik sucht den Takt im Ton des Videos, Ausrichten an Sprache die
  gesprochenen Abschnitte. Beides läuft auf dem Gerät. Ist nichts zu erkennen, gilt
  das eigene Tempo, und ein Hinweis nennt den Grund.

## Live-Vorschau

`l8engine_addon_preview` baut das Add-on in einer Kopie des Projekts und rendert
kleine Bilder mit derselben Engine wie der Export. Das Projekt bleibt unberührt,
eine neue Eingabe bricht die alte Vorschau ab. Lange Add-ons zeigen Anfang und
Schluss, der Fortschrittsbalken läuft im Zeitraffer. Die Bilder zeichnet
`AddonPlayer` direkt auf ein Canvas, React rendert beim Abspielen nicht mit.

## Ein Add-on ergänzen

1. Eintrag in `src-tauri/engine/crates/engine/presets/addons.json` anlegen, mit
   höchstens drei Pflichtfeldern. Der Dialog entsteht daraus von selbst.
2. Eine Funktion mit der Signatur `Build` in `cmd/addons/` schreiben und in
   `builder` eintragen.
3. `cargo test -p l8engine-engine --lib addons` in `src-tauri/engine` prüft jedes
   Add-on in allen vier Formaten samt Undo.
4. Vorschaustreifen und Prüfbögen rendern, die Prüfbögen ansehen und die Streifen
   umwandeln:
   `L8_ADDON_OUT=<Ordner> cargo test -p l8engine-engine --lib -- --ignored render_addon_previews`,
   danach `node scripts/render-addon-previews.mjs <Ordner>`.
5. Eine Eval-Aufgabe in `tests/agent-evals/tasks/` ergänzen.
