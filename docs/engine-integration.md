# EffectCraft in L8

## Lokaler Quellcode

Der vollständige Upstream-Checkout liegt in `src-tauri/engine`, einschließlich
`crates`, `apps`, Tests, Dokumentation und Lizenzdateien. Kein externer
EffectCraft-Dienst und keine vorinstallierte EffectCraft-App werden benötigt.

Quelle: https://github.com/storytold/effectcraft
Commit: `a926aa9182582b3f77966659faa0ef3fa90a81f8` (0.19.0).
Der Checkout ist eine lokal integrierter und auf L8 umbenannter Quellcode. Der ursprüngliche Commit ist oben dokumentiert; eigene Änderungen liegen direkt im Projekt. Updates müssen bewusst erfolgen.

`src-tauri/Cargo.toml` bindet `effectcraft-host` und `effectcraft-automation` über
lokale Dateipfade ein. Cargo löst deren interne Module ebenfalls aus diesem
Checkout auf. Drittanbieter-Crates sowie FilmCraft und craft-libs werden beim
ersten Build heruntergeladen; ihre Revisionen stehen in Cargo.lock bzw. im
Upstream-Workspace. „Lokaler EffectCraft-Code“ bedeutet nicht, dass sämtliche
transitiven Drittanbieterabhängigkeiten offline mitgeliefert werden.

## Laufzeit

React → Tauri `l8engine_call` → einzelner Engine-Thread → EffectCraft Session.
Die Session lebt über alle Aufrufe hinweg, einschließlich Undo/Redo und Cache.
Native Operationen blockieren nicht den Tauri-UI-Thread. Befehle werden in
Reihenfolge ausgeführt. Vorschauen verwenden den echten CPU-Renderer und
liefern PNGs mit maximal 960 Pixeln an der längsten Seite.

Die React-Oberfläche bietet Kompositionserstellung, Demo-Projekt, Projekt-
Öffnen/Speichern, Medienimport, grundlegende Ebenenerstellung, Einzelframe-
Navigation, Timeline-Ebenenauswahl, Export und einen durchsuchbaren Katalog
aller registrierten Engine-Befehle einschließlich Parameterdokumentation und
Verfügbarkeitsgrund. Die letzte Antwort lässt sich als JSON prüfen.

## Umfang und offene Arbeit

Dies ist eine erste Integration, keine fertige Nachbildung aller EffectCraft-
Panels. Die ursprüngliche Oberfläche liegt lokal in `crates/ui-egui`, wird aber
nicht in React eingebettet. Im Headless-Modus funktionieren UI-gebundene Befehle
nicht; Fehlermeldungen werden angezeigt. Ein Befehl im Katalog ist kein Beleg,
dass bereits ein eigener grafischer Workflow dafür existiert.

Noch offen: grafischer Kurven-/Keyframe-Editor, Masken- und Formwerkzeuge im
Viewer, grafische Effekt- und Eigenschaftenbearbeitung, Drag-and-drop,
Echtzeit-Playback mit Audio, GPU-Anbindung, Exportfortschritt/Abbruch im React-UI,
Dateidialoge, automatische Wiederherstellung, Three.js und KI-Provider.
Die Engine ist derzeit nur in der Desktop-App erreichbar; Browserbetrieb
benötigt eine eigene WASM-Anbindung.

## Lizenz

Upstream-Code: MIT ODER Apache-2.0. Siehe `src-tauri/engine/LICENSE-MIT`,
`LICENSE-APACHE`, `NOTICE` und `ATTRIBUTION.md`. Assets behalten ihre jeweiligen
Lizenzen. Die ursprünglichen Marken-Assets bleiben Teil des unveränderten
Quellcode-Checkouts und werden nicht in die L8-Oberfläche übernommen. Vor einer
Veröffentlichung muss das konkrete Distributionspaket samt Hinweisen und
Asset-Lizenzen überprüft werden.

## Prüfungen

Frontend: `bun run build` und `bun run test`.
Native Integration: `cargo test --manifest-path src-tauri/Cargo.toml --lib`.
Die nativen Tests verwenden den echten Renderer und Exporter, keine IPC-Mocks.
Sie prüfen Pixel, Animation, H.264-Export und anschließenden Import, Undo/Redo,
Projektdatei-Roundtrip und Fehlerbehandlung.
