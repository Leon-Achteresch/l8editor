# L8 Editor: Rust-Engine und Editor-Anbindung

## Quellcode und Herkunft

Die Engine liegt direkt in `src-tauri/engine/`. Die lokalen Cargo-Pakete heißen
`l8engine-*`; die Tauri-Anbindung liegt in `src-tauri/src/l8engine.rs`.
Der gesamte Quellcode wird lokal kompiliert. Kein externer Renderdienst und
keine separat installierte Editor-App werden benötigt.

Die übernommene Grundlage ist EffectCraft 0.19.0, Commit
`a926aa9182582b3f77966659faa0ef3fa90a81f8`:
https://github.com/storytold/effectcraft.
Es handelt sich um bearbeiteten Fremdcode, nicht um eine unabhängige
Neuentwicklung. Lizenz- und Copyright-Hinweise bleiben erhalten.
Der ursprüngliche Asset-Nachweis liegt in `docs/third-party/engine-attribution.md`.
Übernommene historische Referenzen und Quell-URLs sind Herkunftsdokumentation.

Cargo bindet `l8engine-host` und `l8engine-automation` über lokale Dateipfade ein.
Interne Engine-Pakete kommen ebenfalls aus diesem Verzeichnis. Drittanbieter-
Crates, FilmCraft und craft-libs werden beim ersten Build heruntergeladen;
ihre Versionen/Revisionen sind in den Cargo-Dateien festgehalten.

## Laufzeit

React → Tauri `l8engine_call` → einzelner Engine-Thread → Rust-Session.
Die Session lebt über die Aufrufe hinweg, einschließlich Undo/Redo und Cache.
Native Operationen blockieren den Tauri-UI-Thread nicht. Befehle werden in
Reihenfolge ausgeführt. Vorschauen verwenden den echten CPU-Renderer und
liefern PNGs mit maximal 960 Pixeln an der längsten Seite.

`l8.snapshot` liefert Projekt, aktive Komposition und den Eigenschaftenbaum der
ersten ausgewählten Ebene zusammen aus derselben Session. Der Inspector zeigt
Werte zur aktuellen Kompositionszeit. Schreiboperationen übergeben die
Komposition, die konkrete Ebene und ausdrücklich `timeBase: comp`.
Keyframes aus dem Eigenschaftenbaum verwenden dagegen Ebenenzeit:
`compTime = layer.start + key.time * layer.stretch / 100`.
Das gilt auch für rückwärts laufende Ebenen. Easy Ease, Linear und Löschen
laufen mit der Auswahl des konkreten Keys in einem atomaren Engine-Batch;
ein Undo setzt die Bearbeitung zurück.

## Im React-Editor verfügbar

- Kompositionserstellung und Demo-Projekt
- Projekt öffnen/speichern und Medienimport über Dateipfade
- Text-, Farb-, Form-, Null-, Kamera- und Lichtebenen anlegen
- Vorschau, Einzelframe-Navigation, Timeline-Scrubbing und Ebenenauswahl
- Eigenschaftenbaum mit Zahlen, Vektorkomponenten, Booleans und Auswahlwerten;
  komplexe Werte sind vorerst als JSON editierbar
- Keyframes setzen/aktualisieren, zu Keys springen, Easy Ease/Linear und Löschen
- durchsuchbare Effektbibliothek und Effekte auf die ausgewählte Ebene anwenden;
  ihre Parameter stehen anschließend im Eigenschaftenbaum
- Export über die Render Queue sowie erweiterter Engine-Befehlskatalog
- separate Lizenz-/Quellenansicht mit eingebetteten Originalhinweisen

Noch offen: grafischer Kurveneditor, Masken-/Formwerkzeuge im Viewer,
Drag-and-drop, Echtzeit-Playback mit Audio, GPU-Anbindung,
Exportfortschritt/Abbruch im React-UI, Dateidialoge, automatische
Wiederherstellung, Three.js und KI-Provider. Der Browserbetrieb benötigt eine
WASM-Anbindung. UI-gebundene Befehle des ursprünglichen nativen Frontends
funktionieren nicht im Headless-Modus und melden Fehler. Der Katalog allein
bedeutet keine vollständige grafische Umsetzung aller Funktionen.

Die alternative egui-Oberfläche bleibt im Quellcode erhalten. Ihr App-Typ heißt
`L8App`. Automatische Updates sind deaktiviert, solange keine eigene
L8-Releasequelle konfiguriert ist; fremde Releases dürfen L8 nicht ersetzen.

## Lizenz und Veröffentlichung

Siehe `src-tauri/engine/LICENSE-MIT`, `LICENSE-APACHE` und `NOTICE` sowie
`docs/third-party/engine-attribution.md` und die Asset-Sidecars. Originaltexte
werden in der Lizenzansicht mit der App ausgeliefert. Assets behalten ihre
jeweiligen Lizenzen. Die React-Oberfläche nutzt keine ursprünglichen
Markenlogos. Der vollständige übernommene Quellbaum enthält zusätzlich die
historischen Frontends und Verpackungsskripte; diese sind kein freigegebenes
L8-Distributionspaket und benötigen vor eigener Veröffentlichung eine separate
Prüfung und Entfernung ursprünglicher Marken-Assets.

## Prüfungen

- `bun run build` (einschließlich TypeScript)
- `bun run test`
- `cargo test --manifest-path src-tauri/Cargo.toml --lib`
- `CARGO_TARGET_DIR="$PWD/src-tauri/target" cargo check --manifest-path src-tauri/engine/Cargo.toml -p l8engine-ui-egui --tests`

Native Tests verwenden echte Renderer und Exporter. Sie prüfen Pixel,
Animation, H.264-Export und Reimport, Undo/Redo, Projektdatei-Roundtrip,
verschobene/gestreckte Keyframes und Fehlerbehandlung. UI-Tests prüfen
Eigenschaften-/Effektbearbeitung, Eingabevalidierung, Keyframe-Batches,
Timeline-Navigation und das Entfernen veralteter Vorschauen bei Renderfehlern.
