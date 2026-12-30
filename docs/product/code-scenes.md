# Code-Szenen im KI-Studio

Die KI baut Einstellungen als Programm: echtes 3D mit three.js, HTML, CSS und SVG je Bild,
Federn und Zeitkurven wie bei Remotion. l8editor rendert die Szene Bild für Bild in einem
abgeschotteten Rahmen und legt sie als normales Video ins Projekt. Entscheidung: D67.

Der Weg über die Engine (`scene3d.*`, Keyframes, `motion.apply`) bleibt für alles, was von Hand
bearbeitet werden soll. Code-Szenen sind für Bilder da, die nach Agentur aussehen sollen.

## Ablauf

1. Die KI ruft das Studio-Werkzeug `code_scene` auf.
2. Rust legt einen Auftrag an und sendet das Ereignis `studio-stage-job` mit der Auftragsnummer.
3. Das Frontend (`src/features/studio/stage/host/`) holt den Auftrag, öffnet einen unsichtbaren
   `<iframe sandbox="allow-scripts">` auf das eigene Protokoll `l8scene` und schickt ihm Laufzeit,
   Szenencode und Auftrag über einen `MessagePort`.
4. Die Laufzeit (`src/features/studio/stage/runtime/`) liefert Bilder als RGBA. Das Frontend reicht
   sie als Rohdaten an Rust.
5. Rust schreibt daraus einen Bilderbogen für die KI (`preview`) oder eine Videodatei im
   Projektordner und legt sie als Ebene in die Komposition (`render`).

## Werkzeug `code_scene`

| Feld | Bedeutung |
| --- | --- |
| `action` | `guide` (Anleitung zum Baukasten, mit `example` ein vollständiges Beispiel: `titel`, `app`, `produkt`, `daten`, `logo`), `preview` (ansehen, nichts am Projekt ändern), `render` (fertig rechnen und einsetzen), `read` (Code und Einstellungen lesen) |
| `scene` | Name der Szene, eindeutig im Projekt |
| `code` | vollständiger Code, beim ersten Mal Pflicht |
| `edits` | `[{find, replace}]` auf den letzten Stand; jedes `find` muss genau einmal vorkommen |
| `duration` | Sekunden, 0,2 bis 60, beim ersten Mal Pflicht |
| `comp` | Ziel, sonst die Hauptkomposition; gibt Breite, Höhe und Bildrate vor |
| `width`, `height` | nur wenn die Szene kleiner als das Bild sein soll |
| `transparent` | Hintergrund durchsichtig |
| `media` | `{name: Nummer}` aus dem Studio-Kontext: Bilder, SVG, Videos, 3D-Modelle (glb) |
| `fonts` | `["Inter:700", "Playfair Display:600"]`, Vorgabe Inter 400 bis 800 |
| `times`, `count` | nur `preview`: Zeitpunkte oder Anzahl, höchstens 12, Vorgabe 6 |
| `start` | nur `render`: Sekunde in der Komposition; fehlt sie bei einer schon eingesetzten Szene, bleiben alle Ebenen, wo sie sind |
| `quality` | nur `render`: `schnell` oder `fein` (Vorgabe) |
| `only` | nur `render`: `sound` rechnet nur den Ton und setzt nur eine Tonebene ein, für Musik und Geräusche über das ganze Video. Der Auftrag hat dann `indexes: []` |

`guide`, `preview` und `read` sind lesend und im Plan-Modus erlaubt. `render` ändert das Projekt in einem
Rückgängig-Schritt. Fehler im Szenencode kommen mit Meldung und Zeile im Code der KI zurück,
Ausgaben von `console.log` und `console.warn` bis 20 Zeilen.

Dateien: `<Projektordner>/Szenen/<name>/<hash>.mp4` (undurchsichtig, H.264) oder `<hash>.mov`
(transparent, ProRes 4444), daneben `<hash>.json` mit Code und Einstellungen und, wenn die Szene
Ton hat, `<hash>.wav`. Eine Datei wird nie überschrieben: Ältere Versionen des Projekts zeigen
weiter auf ihre eigene Datei samt Code.

## Auftrag und Nachrichten

Rust-Befehle für das Frontend:

- `studio_stage_job(id)` → `{id, kind: "preview"|"render", code, width, height, fps, duration, transparent, samples, indexes: number[]|null, media: [{name, url, kind: "image"|"svg"|"video"|"model", width, height, duration}], fonts: [{family, weight, url}]}`.
  `indexes` nennt bei `preview` die gewünschten Bilder, `null` heißt alle.
- `studio_stage_frame` → Rohkörper RGBA (Breite × Höhe × 4, oberste Zeile zuerst, Alpha nicht
  vormultipliziert), Kopfzeilen `x-stage-job`, `x-stage-index`, `x-stage-width`, `x-stage-height`. Antwort `{go: boolean}`; `false`
  heißt aufhören.
- `studio_stage_layout(id, index, objects)`: bei `preview` für jedes Bild, bei `render` alle 0,25 s.
- `studio_stage_sound` → Rohkörper Float32 Stereo verschränkt, 48 kHz, Kopfzeile `x-stage-job`.
- `studio_stage_done(id, error: {message, line?} | null, log: string[])`.
- Ereignis `studio-stage-cancel` mit der Auftragsnummer: Rahmen sofort entfernen.

Nachrichten über den `MessagePort` (Typen in `src/features/studio/stage/types/stage-messages.ts`):

- hinein: `{type: "start", job}`, `{type: "frame", index, width?, height?}`, `{type: "layout", index}`, `{type: "sound"}`
- heraus: `{type: "ready", frames, hasSound}`, `{type: "frame", index, width, height, pixels}`,
  `{type: "layout", index, objects}`, `{type: "sound", samples: Float32Array | null}`, `{type: "failed", message, line?}`, `{type: "log", line}`

## Regeln in Rust

- Die Startseite des Rahmens ist `convertFileSrc("", "l8scene")`. Sie wartet auf genau eine Nachricht
  `{type: "boot", runtime}` ihres Elternfensters mit einem `MessagePort`, wertet den Text aus und reicht den
  Port als Fensternachricht `{type: "port"}` weiter. Scheitert das, kommt `failed` über den Port.
- Bilder kommen einzeln und genau in der Reihenfolge von `indexes`. Die Antwort wartet, bis das Bild
  übernommen ist; mehr als ein Bild in Arbeit und eines in Wartung liegt nie im Speicher.
- Antwortet 20 s kein Fenster oder kommt 90 s kein Lebenszeichen, endet der Auftrag. Wechselt das
  Projekt oder stoppt der Nutzer, ebenso. Halbe Dateien (`.part`) verschwinden dabei.
- Es läuft immer nur ein Auftrag. Länge und Bildzahl liegen auf ganzen Bildern, Breite und Höhe sind gerade.
- Teilbilder je Bild: `preview` 16, `schnell` 8, `fein` 32.
- Der Dateiname ist die Prüfsumme aus Code, Einstellungen, Medien, Schriften und Fassung der App. Ist
  genau diese Datei schon da, wird sie nur eingesetzt und nicht neu gerechnet.
- Der letzte Stand jeder Szene liegt je Chat in `scenes.json`, auch wenn er fehlerhaft war oder nur
  angesehen wurde. Übernimmt sie eine gelöste Kamera, liegt diese dabei: Vorschau und erstes Rendern zeigen dieselbe,
  auch nach einem Neustart. Zeigt das Projekt nach Rückgängig oder „Version zurückholen“ auf eine andere Datei,
  gilt deren Code.
- Eine undurchsichtige Szene in voller Größe liegt unter Titeln und über anderen Bildern, jede andere ganz vorn.
  Der Ton liegt als eigene Ebene darunter und ist mit dem Bild gruppiert.
- Eine übernommene Kamera liegt in `<hash>.json`. Solange Video, `from`, Bildrate und Länge passen, nimmt ein neuer
  Lauf genau diese Kamera; sonst löst er neu und weist darauf hin, dass sich Ursprung und Maßstab verschieben können.
- `clear: ["width", "height", "camera"]` entfernt diese Einstellungen wieder. Ein leeres Feld (`null`) ändert nichts.
- Vor dem Rechnen prüft Rust den freien Platz (geschätzte Größe plus 1 GB). Ist der Ordner `Szenen` größer als 5 GB,
  steht das als Hinweis im Ergebnis. Gelöscht wird nie von selbst.
- Scheitert das Einsetzen, nimmt `host.change` alle Teilschritte zurück. Wird mittendrin gestoppt, setzt die Engine
  die fertige Szene noch ein und die Dateien bleiben.
- Beim Ersetzen ändert sich nur die Quelle. Endete eine Ebene genau mit der Szene, endet sie auch mit der neuen
  Fassung; gekürzte Ebenen behalten ihr Ende.
- `studio::stage::layout_at(project, item, time)` liest die gespeicherte Lage der Objekte einer eingesetzten Szene.

## Abschottung

- `l8scene` liefert drei Dinge: die Startseite des Rahmens, Medien und Schriften eines laufenden
  Auftrags unter einer zufälligen Kennung. Alles andere ist 404. Nach dem Auftrag gilt die Kennung nicht mehr.
- Eigene CSP der Startseite: kein Netz außer `l8scene`, kein Formular, kein Fenster, kein eingebetteter Rahmen.
- Der Rahmen hat keine eigene Herkunft (`sandbox="allow-scripts"`), sieht weder App noch Speicher und
  darf keinen Tauri-Befehl aufrufen. `bun scripts/stage-escape-check.mjs <Debug-Port>` versucht in der laufenden
  App jeden bekannten Weg nach draußen und endet mit Fehler, sobald einer offen ist.
- Bevor Szenencode läuft, sperrt `boot.js` die Brücken der App (`chrome.webview`, `webkit`) und WebRTC. Die CSP
  erlaubt das Startskript über seine Prüfsumme statt über eine Nonce: Eine Nonce könnte die Szene auslesen und
  damit in einem eigenen `srcdoc`-Rahmen Skripte starten, denn `frame-src 'none'` gilt für `srcdoc` nicht.
  Nur das Startskript selbst kann dort laufen. Es sperrt dann zuerst die Brücken, CSP und Abschottung gelten weiter.
- `window.webkit` lässt sich in WebKit nicht ersetzen. `boot.js` sperrt deshalb dort `messageHandlers` am Prototyp.
- WebKit wendet die CSP nicht auf `<link rel="preconnect">` an: Es öffnet damit eine Verbindung zu einem beliebigen
  Rechner und verrät dessen Namen, ohne dass eine Anfrage folgt. `boot.js` und die HTML-Flächen lehnen `<link>`
  deshalb ab. Das ist nur eine erste Hürde nach bestem Bemühen, keine Grenze wie CSP und Abschottung: Wer es
  darauf anlegt, findet womöglich einen anderen Weg, ein solches Element zu erzeugen.
- Auf dem Mac bremst das System verdeckte Fenster stark. Solange ein Auftrag läuft, spielt die App dort
  deshalb einen kaum hörbaren Ton (`keep-awake.ts`) und schließt ihn danach immer.
- Meldet sich eine Szene 90 s nicht, wird der Rahmen entfernt und die KI bekommt eine Fehlermeldung.
- Die Laufzeit lädt nie etwas aus dem Internet. `TTFLoader` aus three.js ist verboten: er holt
  opentype.js von einem CDN. Schriften liest das mitgelieferte Paket `opentype.js`.

## Was der Szenencode schreibt

```js
export default async function scene({ THREE, stage, kit, motion, media, width, height, fps, duration }) {
  const { spring, interpolate, ease, stagger } = motion;
  stage.look({ environment: "studio", aperture: 0.05 });
  kit.backdrop({ color: "#d8452e" });
  const title = await kit.text("Frisch", { size: 1.3, material: kit.material.satin({ color: "#fff3e2" }) });
  stage.add(title);
  stage.focus(title);
  stage.html((t) => `<div style="...">${Math.round(interpolate(t, [0, 1], [0, 98], ease.out))} %</div>`);
  stage.sound((audio) => { audio.whoosh(0); audio.hit(0.4); audio.music({ mood: "warm", bpm: 96 }); });
  return (t) => {
    title.letters.forEach((letter, i) => { letter.position.y = (1 - spring(t, { delay: stagger(i, 0.05) })) * 3; });
    stage.camera.orbit({ angle: interpolate(t, [0, duration], [-18, 12]), height: 1.2, distance: 9 });
  };
}
```

Regeln: `t` in Sekunden. Gleiche Zeit ergibt gleiches Bild: `Math.random` und die Uhr sind durch
feste Werte ersetzt. Die Funktion darf für beliebige Zeiten in beliebiger Reihenfolge aufgerufen
werden, auch mehrmals je Bild (Bewegungsunschärfe). Namen und Vorgaben des Baukastens stehen in
`src-tauri/src/studio/stage/guide.md`; diese Datei liefert `guide`. Die Beispiele liegen als
`src-tauri/src/studio/stage/examples/<name>.js` daneben und laufen im Test der Laufzeit mit.

## Bildqualität

Jedes Bild entsteht aus mehreren Teilbildern, die leicht versetzt gerechnet und gemittelt werden.
Daraus kommen Kantenglättung, Bewegungsunschärfe, Tiefenschärfe, weiche Schatten und
Umgebungsschatten zugleich. Danach folgen Leuchten, Tonwertkurve, Vignette und feines Korn.

`samples` im Auftrag ist die Obergrenze der Teilbilder je Bild. Die Laufzeit nimmt weniger, wenn sich
kaum etwas bewegt und nichts unscharf ist. Dieselbe Zeit ergibt dieselben Bytes, in jeder Reihenfolge.

Der Ton entsteht ohne `OfflineAudioContext` in reiner Rechnung und ist deshalb auf jedem Rechner gleich.

## Werkzeuge für die Entwicklung

- `bun scripts/stage-gallery.mjs <szene.js>` rendert eine Szene über das echte Nachrichtenprotokoll in
  unsichtbarem Edge: Einzelbilder und Bogen, mit `--video` ein MP4 mit Ton, mit `--layout` die Raumtabelle,
  mit `--bench` nur die Zeiten.
- `bun scripts/stage-check.mjs` prüft alle Beispiele: gleiche Bytes, Hochformat, Farbtreue, Transparenz,
  Fehlerzeilen, Ton und Raumtabelle.

## Raumverständnis: Werkzeug `space`

Die KI soll nicht raten, wo etwas steht. `space` beantwortet für einen oder mehrere Zeitpunkte: Was
ist im Bild, wo genau, wie groß, was liegt vorn, was verdeckt was, was ist angeschnitten, wo ist Platz.

| Feld | Bedeutung |
| --- | --- |
| `comp` oder `item` | Komposition (Vorgabe: Hauptkomposition) oder Medium aus dem Studio-Kontext |
| `times` | bis zu 6 Zeitpunkte, Vorgabe: Mitte |
| `track` | nur bei Videos: Kamerabewegung im Raum lösen (Kamera, Boden, feste Punkte) |

Antwort: ein Bild mit Koordinatenraster und nummerierten Rahmen, dazu eine Tabelle. Quellen:

- Ebenen: Rahmen nach allen Bewegungen, Reihenfolge vorn nach hinten, Schriftinhalt, Verdeckung in Prozent,
  Anteil außerhalb des Bildes; bei 3D-Ebenen Lage im Raum und Abstand zur Kamera.
- Code-Szenen: `objects` aus der Laufzeit, gespeichert in `<hash>.json`:
  `{name, kind, box: [x, y, Breite, Höhe] in Pixeln, world: [x, y, z], size: [x, y, z], distance, visible: 0 bis 1, text?}`.
- Echte Videos und Bilder: Gesichter und Hauptmotiv als Rahmen, freie ruhige Flächen für Schrift,
  mit `track` die gelöste Kamera samt Boden.

Die Tabelle nennt je Objekt eine Zeile, vorn nach hinten, höchstens etwa 40. Darunter stehen drei Zeilen: was
störend überlappt, was angeschnitten ist, wo Platz für Schrift ist (F1 bis F3, mit Helligkeit und passender
Schriftfarbe). Füllt eine verschachtelte Komposition das Bild, stehen ihre Ebenen einzeln da. Bei mehreren
Zeitpunkten behält jedes Objekt seine Nummer und bekommt Richtung und Tempo. Gemessen wird an gerenderten Pixeln,
das Werkzeug ändert weder Projekt noch Auswahl noch Zeitmarke.

Gesichter findet nur das Gesichtsmodell, das der Nutzer in den Einstellungen laden kann. Fehlt es, sagt die Antwort
das und nennt weiter das nach Farbe geschätzte Hauptmotiv. `space` lädt nie etwas herunter.

`track` löst höchstens 20 s am Stück. `times` grenzt den Bereich ein. Die Antwort nennt Güte, Weg, Blickwinkel und
feste Punkte, das Bild zeigt den gefundenen Boden als Netz. `space::solved_track(session, item, from, fps, frames)`
liefert einen Auftrag, der außerhalb der Engine läuft und `StageCameraTrack` zurückgibt: rechtshändig, y oben, Blick
entlang −z, `fov` senkrecht in Grad für das ganze Bild des Videos, Quaternion x, y, z, w. Der Boden ist y = 0, der
Ursprung liegt dort, wo die Kamera zuerst hinsieht, 10 Einheiten entfernt. Steht die Kamera still oder schwenkt sie
nur, gibt es keinen Boden. Gelöste Kameras bleiben bis zum Beenden der App gemerkt.

`preview` von `code_scene` liefert dieselbe Tabelle für seine Bilder gleich mit. Ein gelöstes Video kann eine
Code-Szene als Kamera übernehmen: `camera: {item, from}` an `code_scene`, dazu `transparent`. Dann steht ein
3D-Objekt fest im gefilmten Raum. In der Szene liefert `stage.camera.follow()` diese Kamera, `kit.shadowCatcher()`
fängt den Schatten auf dem echten Boden.
