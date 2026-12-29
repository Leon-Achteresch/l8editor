use l8engine_keyframe::Justify;

use super::sound::Sound;
use super::stage::{Area, Lettering, Stage};
use super::values::{Values, paint};
use super::words::{tidy, width_of};

const CONTEXTS: [[&str; 2]; 6] = [
    ["und plötzlich wird die", "zum Anfang einer neuen Geschichte."],
    ["Es braucht nur eine andere", "und alles kommt in Bewegung."],
    ["Was bleibt, ist diese", "mitten im Wandel unserer Zeit."],
    ["Zwischen den Zeilen liegt", "als Einladung, weiterzudenken."],
    ["Wir entdecken jeden Tag", "in den kleinen Dingen des Lebens."],
    ["Die Zukunft beginnt mit", "und dem Mut, genauer hinzusehen."],
];
const BODY: [&str; 8] = [
    "Geschichten entstehen dort, wo wir genauer hinsehen und neue Fragen stellen.",
    "Es sind die kleinen Momente, die unsere Sicht auf die Welt verändern.",
    "Aus Gedanken werden Ideen. Aus Ideen wird etwas, das uns weiterbringt.",
    "Ein neuer Blick auf das Bekannte öffnet Räume für das Unerwartete.",
    "Wir sammeln Eindrücke, verbinden die Punkte und schreiben weiter.",
    "Nicht jede Antwort steht schon fest. Manchmal beginnt alles mit Neugier.",
    "Was gestern noch am Rand lag, rückt heute in die Mitte der Geschichte.",
    "Und mit jeder Seite wächst die Lust, den nächsten Schritt zu gehen.",
];
const LEAD_IN: &str = "In den Geschichten unserer Zeit";
const FOCUS: usize = 4;
const LINES: usize = 9;
const SAFE_WIDTH: f64 = 0.72;
const SIZES: [f64; 4] = [0.105, 0.11, 0.115, 0.12];
const LEADING: f64 = 1.48;

struct Paper {
    font: &'static str,
    paper: [f64; 4],
    ink: [f64; 4],
}

fn paper(style: &str) -> Paper {
    let (font, paper, ink) = match style {
        "typewriter" => ("Courier New", "#f1ede4", "#302d28"),
        "editorial" => ("Arial", "#f4f3ee", "#202220"),
        _ => ("Times New Roman", "#eee9de", "#24221f"),
    };
    Paper { font, paper: paint(paper), ink: paint(ink) }
}

fn cropped(style: &Lettering, line: &str, width: f64) -> String {
    let words: Vec<&str> = line.split(' ').collect();
    let fits = (1..=words.len()).find(|count| width_of(style, &words.get(..*count).unwrap_or_default().join(" "), style.size) > width).unwrap_or(words.len());
    words.get(..fits).unwrap_or_default().join(" ")
}

pub fn build(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    let look = paper(values.text("style"));
    let (width, height) = (stage.width, stage.height);
    stage.fill("Papier", look.paper);
    let phrase = tidy(values.text("text"));
    let seconds = values.number("duration");
    let count = (seconds * values.number("speed")).round().max(1.0) as usize;
    for index in 0..count {
        let style = Lettering { font: look.font, size: width.min(height) * SIZES[index % SIZES.len()], color: look.ink, justify: Justify::Left, bold: false };
        let natural = width_of(&style, &phrase, style.size).max(1.0);
        let size = style.size * (width * SAFE_WIDTH / natural).min(1.0);
        let style = Lettering { size, ..style };
        let wide = width_of(&style, &phrase, size);
        let [before, after] = CONTEXTS[index % CONTEXTS.len()];
        let mut lead: Vec<&str> = LEAD_IN.split(' ').chain(before.split(' ')).collect();
        while lead.len() > 1 && width_of(&style, &format!("{} ", lead.get(1..).unwrap_or_default().join(" ")), size) >= (width - wide) / 2.0 {
            lead.remove(0);
        }
        let prefix = lead.join(" ");
        let offset = width_of(&style, &format!("{prefix} {phrase}"), size) - wide;
        let left = width / 2.0 - wide / 2.0 - offset;
        let lines: Vec<String> = (0..LINES)
            .map(|line| if line == FOCUS { format!("{prefix} {phrase} {after}") } else { BODY[(line + index) % BODY.len()].to_string() })
            .map(|line| cropped(&style, &line, width - left))
            .collect();
        let (from, to) = (seconds * index as f64 / count as f64, seconds * (index + 1) as f64 / count as f64);
        let mark = Area::new(width / 2.0, height / 2.0, 0.0, 0.0).grown(wide / 2.0 + size * 0.15, size * 0.59);
        let block = stage.block("Markierung", mark, 0.0, values.color("color"));
        let marker = stage.shape(&format!("Markierung {}", index + 1), vec![block]);
        let leading = size * LEADING;
        let mut doc = style.doc(&lines.join("\n"));
        doc.leading = Some(leading);
        let text = stage.text(&format!("Ausschnitt {}", index + 1), doc, [left, height / 2.0 + size * 0.32 - FOCUS as f64 * leading]);
        for part in [marker, text] {
            stage.show(part, from, to);
        }
    }
    Ok(seconds)
}
