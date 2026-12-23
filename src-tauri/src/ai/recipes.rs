pub const BASICS: &str = "Häufige Wünsche:
- „Mit dem Titel X“ heißt: eine Textebene mit dem Text X, nicht nur der Name der Komposition. layer.newText setzt den Text ohne position in die Bildmitte.
- „Das“ ohne Auswahl meint, was du zuletzt geändert hast.
- Hereinfliegen: add_keyframe auf transform/position, Start eine ganze Bildbreite oder Bildhöhe neben der bisherigen Position, Ziel die bisherige Position, interpolation easyEase.
- Am Ende ausblenden: layer.fade mit out in Sekunden, ohne Angabe eine halbe. Das Ende ist das Ende der Ebene oder Komposition, je nachdem, was früher kommt.
- Vorlagen (anim.applyBuiltinPreset, layer.applyTextPreset) beginnen an der Zeitmarke. Setz sie vorher mit time.set und danach zurück. Buchstabe für Buchstabe: preset typewriter.
- Animation langsamer oder schneller: Keyframes mit keys.set und newTime verschieben. Clips: layer.timeStretch.
- Hintergrundfarbe: comp.settings mit background. Neue Ebenen liegen vorn, nach hinten geht es mit layer.arrange und to back.
- Drehen um die eigene Mitte: vorher layer.centerAnchor.
- Farben immer als #rrggbb.";

pub const RECIPES: &str = "Abläufe (Parameter liest du mit describe_command nach):
- Szenen erkennen: layer.sceneEditDetection mit mode detect und wait true, dann noch einmal mit mode split und den gefundenen cuts.
- Tempo: layer.timeStretch, percent 50 ist doppelt so schnell, 200 halb so schnell. Rückwärts: layer.timeReverse. Standbild an der Zeitmarke: layer.freezeFrame.
- Bild in Formen umwandeln: layer.autoTrace mit output shape.
- Fehlende Medien: footage.missing listet sie auf. Neu verknüpfen kann nur der Nutzer im Medienbereich.
- Keyframes glätten: erst keys.select, dann keys.smooth. Weich anfahren und abbremsen: erst keys.select, dann keys.easyEase.
- Ton zu Bewegung: keys.audioToKeyframes, mit bind direkt an eine Eigenschaft einer Ebene.";

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_engine::commands;

    const MAX_CHARS: usize = 1_200;

    #[test]
    fn the_sections_stay_short() {
        for section in [BASICS, RECIPES] {
            assert!(section.chars().count() <= MAX_CHARS, "{}", section.chars().count());
        }
    }

    #[test]
    fn every_named_command_exists() {
        let text = format!("{BASICS}\n{RECIPES}");
        let named = text
            .split(|letter: char| !(letter.is_ascii_alphanumeric() || letter == '.'))
            .map(|word| word.trim_matches('.'))
            .filter(|word| word.contains('.'));
        let missing: Vec<&str> = named.filter(|word| commands::find(word).is_none()).collect();
        assert!(missing.is_empty(), "{missing:?}");
    }
}
