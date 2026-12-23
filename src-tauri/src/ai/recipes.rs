pub const BASICS: &str = "Häufige Wünsche:
- „Mit dem Titel X“ heißt: eine Textebene mit dem Text X, nicht nur der Name der Komposition. layer.newText setzt den Text ohne position in die Bildmitte.
- „Das“ ohne Auswahl meint, was du zuletzt geändert hast.
- Bewegung und Stil: zuerst fertige Animationen und Looks. motion.presets sucht deutsch oder englisch (search, category, layers), motion.apply wendet an. Vorhandene Keyframes bleiben erhalten. Eigene Keyframes nur bei genauen Zielwerten oder wenn nichts passt.
- Presets: hereinfliegen slideIn, aufploppen popIn, einblenden softIn, Buchstabe für Buchstabe typewriter, schweben float. Einblendungen beginnen am Ebenenanfang, Betonungen am Abspielkopf; at und time ändern das.
- Am Ende ausblenden: layer.fade mit out in Sekunden, ohne Angabe eine halbe. Das Ende ist das Ende der Ebene oder Komposition, je nachdem, was früher kommt.
- Animation langsamer oder schneller: Keyframes mit keys.set und newTime verschieben. Clips: layer.timeStretch.
- Hintergrundfarbe: comp.settings mit background. Neue Ebenen liegen vorn, nach hinten geht es mit layer.arrange und to back.
- Drehen um die eigene Mitte: vorher layer.centerAnchor.
- Farben immer als #rrggbb.";

pub const RECIPES: &str = "Abläufe (Parameter liest du mit describe_command nach):
- Kurzvideo-Effekte (Text-Marker, Karaoke-Untertitel, Wortwechsel im Takt, Laufband, Zähler, Balken, Abstimmung, Chat, Kommentar, Abspann, Vorher-Nachher, Karussell, Zoom): addon.list mit search, mit id alle Felder. addon.create fügt ein, addon.update ändert das vorhandene. Nicht selbst nachbauen.
- Szenen erkennen: layer.sceneEditDetection mit mode detect und wait true, dann noch einmal mit mode split und den gefundenen cuts.
- Tempo: layer.timeStretch, percent 50 ist doppelt so schnell, 200 halb so schnell. Rückwärts: layer.timeReverse. Standbild am Abspielkopf: layer.freezeFrame.
- Bild in Formen umwandeln: layer.autoTrace mit output shape.
- Fehlende Medien: footage.missing listet sie auf. Neu verknüpfen kann nur der Nutzer im Medienbereich.
- Keyframes glätten: erst keys.select, dann keys.smooth. Weich anfahren und abbremsen: erst keys.select, dann keys.easyEase.
- Ton zu Bewegung: keys.audioToKeyframes, mit bind direkt an eine Eigenschaft einer Ebene.";

pub const SCENE_3D: &str = "3D-Szenen:
- Nimm 3D, wenn der Nutzer 3D, Tiefe, Metall, Glas oder eine Kamerafahrt will oder ein Titel, Logo oder Produkt plastisch wirken soll. Untertitel, Bauchbinden, lange Texte und schnelle Schnitte bleiben 2D.
- Fertige Szene: scene3d.template mit template title, product, logo oder flythrough. Gib text, color, material und lighting gleich mit. Ein Modell kommt als path oder item vom Nutzer, nie aus dem Netz.
- Vorhandenes umwandeln: scene3d.make3d gibt Text und Formen Tiefe. Eigenes Modell: scene3d.model.
- Aussehen: material.preset mit matte, plastic, metal oder glass. Licht: scene3d.lighting mit studio, daylight, sunset, neon oder spotlight. Metall und Glas brauchen Licht.
- Bewegung: transform/rotationY dreht um die Hochachse. scene3d.cameraMove fährt die Kamera mit orbit, dollyIn, dollyOut, truck oder crane. scene3d.focus hält eine Ebene scharf.
- Bewege entweder das Objekt oder die Kamera, nicht beides.
- Mit show_steps: Vorlagen, Material und Licht liegen links im Reiter „3D“, Tiefe und Drehung danach in den Eigenschaften.";

pub const EDITING: &str = "Schnitt, Ton, Farbe:
- Löschen ohne Lücke: clip.rippleDelete. Lücken: clip.closeGaps. Alles vor oder nach einer Zeit weg: clip.trimStart, clip.trimEnd mit time. Überall teilen: clip.splitAll.
- Zusammen bewegen: clip.group. Look übertragen: edit.copy, dann clip.pasteAttributes. Tempokurve: clip.speedRamp mit preset.
- Zu leise oder laut: audio.normalize (Social -14 LUFS, TV -23). Musik leiser bei Sprache: audio.duck, music sind die Musik-Ebenen. Sprechpausen: clip.removeSilences. Takt: audio.markBeats.
- Heller, wärmer, kräftiger: color.adjust mit values. Zurück: color.reset.
- Für TikTok, Reels oder Instagram: comp.reframe mit formats 9:16, 4:5, 1:1. fill blur zeigt das ganze Bild.
- Kapitel: je Kapitel comp.addMarker mit time und comment. Untertitel gestalten: text.captionStyle.
- Mehrere Kompositionen exportieren: renderQueue.export mit jobs, output als voller Pfad.
- Zu einem früheren Stand: edit.history.list, dann edit.history.goto.";

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_engine::commands;

    const MAX_CHARS: usize = 1_200;

    #[test]
    fn the_sections_stay_short() {
        for section in [BASICS, RECIPES, EDITING, SCENE_3D] {
            assert!(section.chars().count() <= MAX_CHARS, "{}", section.chars().count());
        }
    }

    #[test]
    fn every_named_command_exists() {
        let text = format!("{BASICS}\n{RECIPES}\n{EDITING}\n{SCENE_3D}");
        let named = text
            .split(|letter: char| !(letter.is_ascii_alphanumeric() || letter == '.'))
            .map(|word| word.trim_matches('.'))
            .filter(|word| word.contains('.'));
        let missing: Vec<&str> = named.filter(|word| commands::find(word).is_none()).collect();
        assert!(missing.is_empty(), "{missing:?}");
    }
}
