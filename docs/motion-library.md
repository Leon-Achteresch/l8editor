# Animationen und Looks

Die Bibliothek im Bereich „Effekte“ zeigt Animationen, Looks, Übergänge und die
einzelnen Effekte. Animationen und Looks kommen aus einem gemeinsamen Katalog in
der Engine. Oberfläche, MCP-Zugang und KI-Agent nutzen dieselben Befehle.

## Befehle

| Befehl | Zweck |
|---|---|
| `motion.presets` | Suchen: `search` (deutsch oder englisch), `category`, `layers` (nur passende), `limit` |
| `motion.apply` | Anwenden: `preset`, `layers`, `direction`, `duration`, `strength`, `ease`, `at`, `time`, `unit`, `stagger`, `order`, `layerOffset`, `replace` |
| `motion.state` | Zuletzt angewendetes Preset, solange es noch der letzte Undo-Schritt ist |

`replace: true` rechnet die letzte Anwendung mit neuen Werten neu, im selben
Undo-Schritt. `replace: "similar"` tauscht nur, wenn das letzte Preset zur
selben Art gehört, und fügt sonst hinzu. Die Oberfläche nutzt das beim
Durchprobieren per Klick.

## Verhalten

- Es entstehen normale Keyframes, Effekte, Text-Animatoren, Masken und
  Ebenenstile. Alles bleibt im Inspector bearbeitbar.
- Vorhandene Keyframes bleiben erhalten. Position und Drehung werden addiert,
  Skalierung und Deckkraft multipliziert.
- Außerhalb der Animation bleibt eine vorhandene Bewegung unverändert, die Kurve
  wird an den Rändern exakt geteilt.
- Eine Ausblendung mitten in der Ebene schaltet spätere Keyframes stumm und
  meldet das. Eine spätere Einblendung holt die Ebene an ihren letzten sichtbaren
  Platz zurück und macht die Keyframes wieder aktiv.
- Ist die Ebene kürzer als die Animation, wird die Animation gekürzt. Eine Ebene
  mit nur einem Bild wird abgelehnt.
- Einblendungen beginnen am Ebenenanfang, Ausblendungen enden am Ebenenende,
  Betonungen starten am Abspielkopf. `at` und `time` ändern das.
- Schleifen schreiben höchstens 720 Keyframes je Eigenschaft. Endet eine Schleife
  deshalb vor der Ebene, steht das in `notes`.

## Ein Preset ergänzen

1. Eintrag in `src-tauri/engine/crates/engine/presets/motion.json` (Bewegung)
   oder `looks.json` (Looks) anlegen. Der Aufbau steht in
   `cmd/motion/catalog.rs`, unbekannte Felder werden abgelehnt.
2. `node scripts/render-motion-previews.mjs` ausführen (braucht `cargo` und
   `ffmpeg`). Das Skript rendert mit der echten Engine die Vorschau-Streifen nach
   `src/editor/effects/previews/`.
3. `cargo test -p l8engine-engine --lib motion` in `src-tauri/engine` prüft jedes
   Preset auf Text, Form und Fläche samt Undo.

Mit `L8_MOTION_ONLY=popIn,slideIn` rendert der Schritt nur einzelne Presets, mit
`L8_MOTION_OUT=<Ordner>` landen Streifen und Prüfbögen (Text, Form und Bild, je
vier Zeitpunkte) in einem eigenen Ordner.

## Führungen

`src/features/guide/lib/guide-presets.json` ordnet den Schnellanimationen der
Führungen (`fade`, `rise`, `slide`, `pop`) ihre Karten zu. Oberfläche und Rust
lesen dieselbe Datei. Wer eine dieser Karten umbenennt, passt auch
`guide-topics.ts` und den Text in `src-tauri/src/ai/guide/mod.rs` an.

## Vorschau

Jede Vorschau ist ein senkrechter Streifen aus 24 Bildern (192 × 108 Pixel, zwei
Sekunden). Beim Überfahren verschiebt CSS den Streifen dreimal, es läuft
kein JavaScript und keine Engine-Abfrage. Bei reduzierter Bewegung bleibt das
Standbild stehen.
