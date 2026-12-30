# Baukasten für Code-Szenen

Du schreibst eine Einstellung als JavaScript. Die App rechnet daraus fertige Bilder: echtes 3D mit weichem Licht, Schatten, Tiefenschärfe und Bewegungsunschärfe, dazu HTML als scharfe Ebene davor. Alle fünf Beispiele (`titel`, `app`, `produkt`, `daten`, `logo`) sind für 6 Sekunden gebaut und laufen in 16:9 und 9:16. Lies vor der ersten Szene das Beispiel, das deiner Aufgabe am nächsten kommt.

## Grundform

```js
export default async function scene({ THREE, stage, kit, motion, media, width, height, fps, duration }) {
  // Aufbau: läuft einmal. Hier entstehen alle Objekte, HTML-Flächen und Töne.
  stage.look({ environment: "studio", aperture: 0.05 });
  kit.backdrop({ color: "#d8452e" });
  const title = await kit.text("HALLO", { size: 1.3, material: kit.material.satin({ color: "#fff1dc" }) });
  stage.add(kit.stand(title));
  stage.focus(title);
  return (t) => {
    // Bild: läuft für jede Zeit t in Sekunden, auch mehrmals und in beliebiger Reihenfolge.
    title.letters.forEach((letter, i) => { letter.position.y = (1 - motion.spring(t, { delay: i * 0.05 })) * 4; });
    stage.camera.orbit({ angle: motion.interpolate(t, [0, duration], [-18, 12]), height: 1.6, distance: 8 });
  };
}
```

- Alles in der Bildfunktion hängt nur von `t` ab. Nie hochzählen (`x += 1`), nie etwas zwischen Bildern merken. Vor jedem Bild stellt die Bühne Lage, Drehung, Größe, Sichtbarkeit, Farben, Kamera und Look auf den Stand nach dem Aufbau zurück.
- Neue Objekte nur im Aufbau, in der Bildfunktion nur bewegen.
- `await` vor: `kit.text`, `kit.svg`, `kit.image`, `kit.video`, `kit.model`, `kit.phone`, `kit.laptop`, `kit.browser`.
- Kein `import`, kein Netz, kein `setTimeout`, keine CSS-Animationen oder `transition`. `Math.random` und die Uhr liefern feste Werte; für Zufall `motion.random("name")` nehmen.
- Ohne Rückgabe steht das Bild still. Eine Szene, die nur `stage.sound` aufruft, ist gültig (für `only: "sound"`).
- Falsche Namen brechen ab und nennen die richtigen. `console.log` kommt bei dir an (höchstens 20 Zeilen).

## Raum und Maße

- Boden liegt bei `y = 0`, `y` zeigt nach oben, `x` nach rechts, `z` zur Kamera. Eine Einheit ist frei; rechne mit Motiven von 1 bis 4 Einheiten.
- Die Kamera steht ohne eigene Angabe bei `[0, 1.4, 9]` und schaut auf `[0, 1, 0]`. Bei Abstand 9 und `fov` 30 ist das Bild auf der Höhe des Motivs 4,8 hoch, in 16:9 also 8,6 breit, in 9:16 nur 2,7 breit.
- Mittelpunkt aller Baukasten-Objekte ist ihre Mitte. `kit.stand(objekt)` stellt sie auf den Boden. Balken wachsen ab `y = 0`.
- Winkel bei Kamera, `turn` und Laptop in Grad. `rotation` an Objekten in Radiant (`Math.PI`).

## stage

- `stage.look({...})` Licht und Bildcharakter, auch je Bild änderbar:
  - `environment: "studio"` | `"white"` (helles Weiß) | `"soft"` (weiches Fensterlicht) | `"daylight"` | `"sunset"` | `"night"` (Neon in Pink und Blau). Setzt alle Lichtwerte neu.
  - `background` Farbe, `["#oben", "#unten"]` oder `null`; nur sichtbar, wo kein `kit.backdrop` steht
  - `exposure: 1`, `light: ~1` Hauptlicht, `sky: ~1` Fülllicht mit Umgebungsschatten, `reflections: 1`
  - `turn: 0` dreht die Spiegelungen in Grad; langsam bewegt läuft das Licht über Metall und Glas
  - `keyFrom: [x, y, z]` Richtung des Hauptlichts, `keyColor`, `keySize: ~1.4` groß = weiche Schatten, 0.3 = harte Sonne
  - `aperture: 0` Tiefenschärfe; 0.03 bis 0.08 wirkt fotografisch
  - `shutter: 0.5` Bewegungsunschärfe, `bloom` Leuchten heller Stellen (0 bis 1), `grain: 0.012`, `vignette`, `contrast: 1`, `saturation: 1`
- `stage.add(a, b, …)` nimmt Objekte auf und gibt das erste zurück.
- `stage.focus(objekt | [x, y, z] | abstand)` Schärfeebene; ohne Aufruf das Ziel der Kamera.
- `stage.html(markup | (t) => markup)` HTML über dem ganzen Bild, siehe unten.
- `stage.sound((audio) => { … })` Ton, siehe unten.
- `stage.scene` die `THREE.Scene`, etwa für `new THREE.PointLight(...)` als Farbakzent.

### stage.camera

Alle nehmen zusätzlich `fov: 30`, `roll: 0` und `shift: [0, 0]`. `shift: [0.18, 0]` schiebt das Motiv um 18 % der Bildbreite nach rechts, ohne die Perspektive zu ändern: So entsteht Platz für Text. Positive zweite Zahl schiebt nach oben.

- `stage.camera.orbit({ angle: 0, height: 1.4, distance: 9, target: [0, 1, 0] })` kreist um das Ziel; `height` ist die Höhe über dem Boden
- `stage.camera.fit(objekt, { angle: 0, tilt: 6, fill: 0.72 })` wählt den Abstand so, dass das Objekt 72 % des Bildes füllt, in jedem Format
- `stage.camera.path([[x, y, z], …], { progress: 0, target: [0, 1, 0] })` fährt eine weiche Bahn ab, `progress` 0 bis 1
- `stage.camera.set({ position: [0, 1.4, 9], target: [0, 1, 0] })` feste Lage
- `stage.camera.shake({ amount: 0.03, speed: 1 })` Handkamera, nach den anderen aufrufen
- `stage.camera.follow()` übernimmt die gelöste Kamera eines echten Videos (Aufruf mit `camera: { item, from }`)
- `stage.camera.toScreen(objekt | [x, y, z])` liefert `[x, y]` in Pixeln, damit HTML an einem 3D-Punkt hängt

## motion

- `spring(t, { delay: 0, stiffness: 120, damping: 14, mass: 1, from: 0, to: 1 })` federt von 0 nach 1. Ruhig: 60/15. Knackig: 190/16. Verspielt: 140/9.
- `interpolate(t, [zeiten], [werte], ease)` hält außerhalb an; Werte dürfen Zahlen, Listen, `#farben` oder Texte mit Zahlen sein
- `ease.out` (Eintritt), `ease.in` (Abgang), `ease.inOut`, `ease.soft` (Kamerafahrt), `ease.back`, `ease.anticipate`, `ease.bounce`, `ease.linear`, `ease.bezier(x1, y1, x2, y2)`
- `stagger(i, 0.05, { from: "start" | "end" | "center" | "random", count })` Verzögerung je Teil
- `random("name")` 0 bis 1, `between("name", von, bis)`, `noise(x, y, seed)` weich von −1 bis 1
- `sequence({ titel: 2, produkt: 3 })` teilt die Szene: `const teil = ablauf(t)` liefert `name`, `t`, `progress`, `enter` und `exit` (0 bis 1 in 0,4 s), `is("titel")`, `part("produkt").progress`. Ohne aktuellen Teil: `visible = false` setzen
- `clamp(x, 0, 1)`, `lerp(a, b, p)`, `mix(a, b, p)`

## kit: Bühne

- `kit.backdrop({ color: "#e9e4dc", colorTop: null, y: 0, depth: 6, radius: 3.5, reflection: 0, blur: 0.4, shadow: 0.72 })` Hohlkehle aus Boden und Wand. Die Farbe kommt genau so ins Bild. `reflection: 0.3` bis `0.5` macht einen glänzenden Boden, gut auf dunklen Farben
- `kit.floor({ color: "#15171c", y: 0, reflection: 0.45, blur: 0.3, shadow: 0.7, size: 26 })` nur Boden, verläuft in den Hintergrund
- `kit.shadowCatcher({ y, strength: 0.62, size: 20 })` unsichtbarer Boden, der nur den Schatten zeigt; für `transparent` und echte Videos

Bei `transparent: true` werden Hohlkehle und Boden von selbst zum Schattenfänger.

## kit: Material

`kit.material.NAME({ color, roughness, … })`, dazu alle Werte von `THREE.MeshPhysicalMaterial`.

- `clay` matt, `satin` seidig (Standard für Farbe), `gloss` lackiert, `paper`, `wood`, `fabric`
- `chrome`, `brushed`, `gold`: leben von `turn` und Bewegung
- `glass` klar (`thickness: 0.7`, `attenuationColor` färbt), `frosted` milchig. Braucht etwas dahinter, das man brechen sieht. Kostet Zeit: höchstens wenige Glasobjekte
- `neon` leuchtet (`emissiveIntensity: 2.2`), stark mit `night` und `bloom: 0.7`
- `screen` für eigene Bildschirme (`emissiveMap`)

`detail: 0` schaltet die feine Oberfläche ab, `detail: 2` macht sie feiner.

## kit: Text und Formen

- `await kit.text("TEXT", { font: "Inter:700", size: 1, depth: size * 0.2, bevel: size * 0.018, material, spacing: -0.02, lineHeight: 1.05, align: "center", width: 0, bend: 0 })` Zeilen mit `\n` oder ab `width`; `bend: 2` legt die Schrift um einen Zylinder mit Radius 2. Ergebnis: `.letters`, `.words`, `.lines`, `.width`, `.height`. Buchstaben ruhen bei Lage 0 und drehen um ihre Grundlinie
- `kit.roundedBox(breite, höhe, tiefe, { radius, material, name })`, `kit.sphere(radius, { material, name })`
- `kit.tube([[x, y, z], …], { radius: 0.06, material, closed: false, smooth: true })` Linie; `.grow(0 bis 1)` zeichnet sie, `.at(p)` ist der Punkt darauf
- `kit.mesh(geometry, material, "Name")` jede Form aus THREE mit richtigen Schatten
- `await kit.svg("<svg…>" | media.logo, { height: 2, width: null, depth: 0.25, bevel: 0.02, material: null })` Logo mit Tiefe, ohne Material in den Farben des SVG; `.parts` einzeln bewegbar. Nur gefüllte Flächen
- `kit.bars({ values, colors: ["#5b6cff"], width: 5, height: 2.6, depth: 0.5, gap: 0.35, material: "satin" })` mit `.bars`, `.tops`, `.grow(p | (i) => p)`
- `kit.grid({ count: [10, 1, 10], gap: 0.5, geometry, material })` bis 6000 Teile; `.each((cell) => { cell.position.y = …; cell.scale.setScalar(…); cell.color.set("#…"); })` mit `cell.x`, `.y`, `.z`, `.index`, `.column`, `.row`, `.layer`
- `kit.confetti({ count: 160, colors, from: [0, 0.5, 0], spread: 1, power: 1, size: 0.09, floor: 0 })`, je Bild `.play(t - start)`
- `kit.stand(objekt, y = 0)` auf den Boden stellen
- `objekt.name = "Dose"` benennt eigene Objekte für die Raumtabelle

## kit: Geräte, Bilder, Medien

`screen` ist HTML, `(t) => HTML`, `kit.screen(breite, höhe, markup)` oder ein Bild oder Video aus `media`.

- `await kit.phone({ screen, height: 3, color: "#2a2c31" })` Bildschirm 390 × 844 CSS-Pixel, oben 60 für die Kamerainsel frei lassen
- `await kit.laptop({ screen, width: 4, open: 108, color: "#c3c6cc" })` 1280 × 800, `.setOpen(grad)`
- `await kit.browser({ screen, width: 5, height: 3.1, title: "deine-seite.de", dark: false })` Inhalt 1280 breit
- `kit.card({ html, width: 3, height: 2, radius: 0.18, depth: 0.06, color: "#ffffff" })` 320 CSS-Pixel je Einheit, liegt im Licht der Szene
- `await kit.image(media.name, { width, height: 3, radius: 0.08, depth: 0 })` `depth: 0` ist ein freigestelltes Bild, darüber eine Tafel
- `await kit.video(media.name, { height: 3, from: 0, speed: 1, loop: false })`
- `await kit.model(media.name, { size: 2.5, height: null, material: null })` glb, mittig

## HTML

- Text im HTML ist immer scharf, wird weder unscharf noch beleuchtet und ist die richtige Wahl für Aussagen, die man lesen soll.
- Maße in Pixeln der Szene. Größen aus `width` und `height` rechnen, nie fest: `font-size:${height * 0.1}px`. Alles mit `position:absolute` und Inline-Stil.
- Eintritt mit Maske: außen `overflow:hidden`, innen `transform:translateY(${(1 - spring(t)) * 110}%)`.
- Zahlen, die zählen: `font-variant-numeric:tabular-nums`.
- `data-name="Titel"` benennt einen Block für die Raumtabelle.
- Schriften: Inter 400 bis 800 ist da, weitere über das Feld `fonts`. Bilder: `<img src="${media.foto.url}">`. Große Bilder als `<img>`, nicht als CSS-Hintergrund, sonst fehlen sie auf manchen Rechnern im ersten Bild.
- Nicht möglich: `<script>`, `<link>`, `<video>`, `<canvas>`, CSS-Animationen, Adressen im Netz.

## Ton

`stage.sound((audio) => { … })`, Zeiten in Sekunden. Alle nehmen `{ gain: 1, pan: 0, pitch: 1 }`.

- `audio.whoosh(t, { length: 0.7 })` am stärksten nach gut der Hälfte: 0,4 s vor der Ankunft starten
- `audio.hit(t, { length: 1.1 })` Aufprall, `audio.sub(t, { length: 1.6 })` tiefer Schub
- `audio.riser(t, { length: 2 })` Anstieg, endet bei `t + length`: genau auf den Schlag legen
- `audio.shimmer(t, { length: 1.6 })` Glitzern, `audio.pop(t)`, `audio.tick(t)`, `audio.click(t)`
- `audio.typing(t, { length: 1.5, speed: 12 })` Tippen
- `audio.music({ mood, bpm, key, from: 0, to: duration, intensity: 0.7, gain: 1, sections: [], hits: [] })`
  - `mood`: `warm`, `elegant`, `driving`, `playful`, `epic`, `dark`, `calm`; `bpm` und `key` (`"D"`, `"F#"`) haben je Stimmung einen guten Wert
  - `hits: [4, 8.5]` Schnitte: Dort beginnt ein neuer Takt mit Anlauf und Akzent. Der letzte Schlag nahe am Ende ist der Schlussakkord und klingt aus
  - `sections: [{ from: 0, to: 4, intensity: 0.25 }, …]` Aufbau von 0 bis 1: unter 0.3 nur Flächen, ab 0.5 Schlagzeug, ab 0.75 alles
- Lautheit und Spitzen stimmen von selbst (−16 LUFS). Geräusche mit `gain` 0.3 bis 0.6 unter die Musik legen.
- Musik über mehrere Szenen: eigene Szene mit `only: "sound"` und der Länge des ganzen Videos, die Schnittzeiten als `hits`. In den Einzelszenen dann keine Musik.

## Regie

Idee zuerst: ein Motiv, eine Aussage, eine Bewegung je Einstellung. Schreib dir in einem Satz auf, was man nach 6 Sekunden weiß.

Bildaufbau
- Das Hauptmotiv füllt 55 bis 80 % der Höhe oder Breite. Zu klein ist der häufigste Fehler.
- Text und Motiv trennen: in 16:9 Text links, Motiv mit `shift: [0.18, 0]` rechts; in 9:16 Text oben, Motiv mit `shift: [0, -0.12]` darunter. Immer `const tall = height > width` auswerten.
- Drei Ebenen: etwas Unscharfes vorn, das Motiv, ruhiger Hintergrund. Mit `aperture` 0.04 bis 0.06 trennt es sich von selbst.
- Zwei bis drei Farben: eine kräftige Fläche, eine Schriftfarbe, ein Akzent. Der Akzent gehört dem Wichtigsten.
- Rand frei halten: 6 % an den Seiten, in 9:16 oben 8 % und unten 14 %.

Kamera
- Immer leicht in Bewegung, aber nur eine Bewegung: 15 bis 30 Grad Kreisen oder 10 % Näherkommen über die ganze Länge, mit `ease.soft`.
- Tiefe Kamera (`height` unter 1.2) macht groß, höhere (2 bis 3) zeigt Ordnung und Boden.
- `fov` 20 bis 30 wirkt edel, über 45 verzerrt.

Licht
- Helle freundliche Marke: `soft` oder `white`. Neutral und kräftig: `studio`. Technik, Logo, Premium: `night` oder `studio` auf dunklem `backdrop` mit `reflection`.
- Dunkle Motive auf dunklem Grund verschwinden: Farbe heller wählen oder `reflections` erhöhen.
- Metall und Glas brauchen Bewegung im Licht: `stage.look({ turn: interpolate(t, [0, duration], [-30, 30]) })`.

Zeit
- In den ersten 0,3 s passiert schon etwas. Nie mit leerem Bild beginnen.
- Eintritte 0,4 bis 0,9 s, versetzt um 0,04 bis 0,1 s je Teil. Danach Ruhe zum Lesen: mindestens 0,3 s je Wort, nie unter 1,2 s.
- Schwere Dinge federn wenig, kleine viel. Bei der Landung Schlag im Ton, Schatten und Bild auf dieselbe Zeit.
- Am Ende steht das fertige Bild mindestens 1 s; nur die Kamera bewegt sich weiter.

3D-Text oder HTML
- 3D-Text für ein bis drei große Wörter, die selbst das Motiv sind. Großbuchstaben ohne Unterlängen stehen gut auf dem Boden, `spacing: -0.035`.
- HTML für Sätze, Zahlen, Namen, Untertitel und alles unter 6 % der Bildhöhe.
- Schilder an Objekten: HTML mit `stage.camera.toScreen(...)`.

Typische Fehler
- Alles schwebt: Dinge mit `kit.stand` aufsetzen oder deutlich schweben lassen, nie knapp über dem Boden.
- Text in der Farbe des Hintergrunds, dünne Schrift unter Gewicht 500, zentrierte Textblöcke mit mehr als zwei Zeilen.
- Zu viele Objekte und Effekte. Lieber ein Motiv in guter Nähe als zehn kleine.
- Übergang mit einer flachen Farbfläche oder halb durchsichtigem HTML über dem Bild: sieht nach Folie aus. Stattdessen `exposure` und `bloom` für 0,1 s hochziehen, die Kamera durch ein Objekt fahren oder hart auf den Schlag schneiden.
- Eis und Glas aus mattem Material wirken wie Stein: `frosted` mit `attenuationColor`, dahinter Licht, das durchscheint.
- Reines Schwarz und reines Weiß als Fläche. Besser `#0e1524` oder `#f7f3ec`.
- Objekte liegen im selben Punkt oder stecken ineinander: Raumtabelle prüfen.

## Prüfen

1. `preview` mit 4 bis 6 Zeiten: Anfang (0.2), Eintritt, Mitte, Ende. Bei Bewegung zwei Zeiten dicht nebeneinander.
2. Die Raumtabelle lesen: `box` in Pixeln, `world` und `size` im Raum, `distance` zur Kamera, `visible` von 0 bis 1. Haupttext braucht `visible` 1, das Motiv über 0.9. Kästen zweier Texte dürfen sich nicht überschneiden.
3. Streng urteilen: Ist das Motiv groß genug? Lesbar in 2 Sekunden? Würde das eine gute Agentur zeigen? Sonst mit `edits` nachbessern, bevor du `render` aufrufst.

## Echtes Video als Bühne

Mit `camera: { item, from }` und `transparent: true` steht ein 3D-Objekt fest im gefilmten Raum:

```js
export default async function scene({ stage, kit }) {
  kit.shadowCatcher();
  stage.look({ environment: "daylight", grain: 0 });
  stage.add(kit.stand(kit.sphere(0.4, { material: kit.material.chrome() })));
  return () => { stage.camera.follow(); };
}
```

Der Boden der gelösten Kamera ist die Höhe von `kit.shadowCatcher()`. `keyFrom` an die Schatten im Video anpassen.
