use l8engine_keyframe::Justify;

use super::highlight::{centre_of, size_factor};
use super::keys::{Curve, key};
use super::sound::Sound;
use super::stage::{Area, Handle, Lettering, Stage, mixed, readable_on};
use super::values::Values;
use super::words::{tidy, width_of};

const TEXT: f64 = 58.0;
const BAND: f64 = 1.75;
const SLANT: f64 = 7.0;
const OVERHANG: f64 = 0.25;
const LOOP: &str = "loopOut(\"cycle\")";

struct Band {
    name: &'static str,
    centre: [f64; 2],
    color: [f64; 4],
    ink: [f64; 4],
    leftwards: bool,
    turn: f64,
}

fn band(stage: &mut Stage, style: &Lettering, piece: &str, band: &Band, seconds: f64, cycles: f64) -> Handle {
    let size = style.size;
    let period =
        (width_of(style, &format!("{piece}{piece}{}", piece.trim_end()), size) - width_of(style, &format!("{piece}{}", piece.trim_end()), size)).max(1.0);
    let reach = stage.width * (0.5 + OVERHANG) + stage.height.min(stage.width) * 0.1;
    let copies = (2.0 * reach / period).ceil() as usize + 2;
    let strip = piece.repeat(copies);
    let [x, y] = band.centre;
    let block = stage.block("Band", Area::new(x - reach, y - size * BAND / 2.0, 2.0 * reach, size * BAND), 0.0, band.color);
    let back = stage.shape(&format!("{} Fläche", band.name), vec![block]);
    let base = y + size * 0.36;
    let left = x - reach - period * 0.5;
    let doc = Lettering { justify: Justify::Left, color: band.ink, ..*style }.doc(strip.trim_end());
    let doc = l8engine_keyframe::TextDoc { direction: l8engine_keyframe::Direction::Ltr, ..doc };
    let text = stage.text(&format!("{} Text", band.name), doc, [left, base]);
    let null = stage.gather(band.name, &[back, text], band.centre);
    stage.set(null, "transform/rotation", &[band.turn]);
    let [start, end] = [[left - x, base - y], [left - x - period, base - y]];
    let (start, end) = if band.leftwards { (start, end) } else { (end, start) };
    stage.keys(text, "transform/position", &[key(0.0, &start, Curve::Linear), key(seconds / cycles, &end, Curve::Linear)]);
    stage.expression(text, "transform/position", LOOP);
    null
}

pub fn build(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let size = stage.px(TEXT) * size_factor(values);
    let style = stage.lettering(values, size);
    let separator = values.text("separator").trim();
    let piece = if separator.is_empty() { format!("{}   ", tidy(values.text("text"))) } else { format!("{} {separator} ", tidy(values.text("text"))) };
    let speed = stage.px(match values.text("speed") {
        "slow" => 150.0,
        "fast" => 560.0,
        _ => 300.0,
    });
    let period = width_of(&style, &format!("{piece}{}", piece.trim_end()), size) - width_of(&style, piece.trim_end(), size);
    let frames = (values.number("duration") / stage.frame()).round().max(2.0);
    let cycles = (values.number("duration") * speed / period.max(1.0)).round().clamp(1.0, (frames / 2.0).floor());
    let seconds = (frames / cycles).round().max(2.0) * cycles * stage.frame();
    let centre = centre_of(stage, values.text("place"), size * BAND);
    let (color, leftwards) = (values.color("color"), values.text("direction") == "left");
    let front = Band { name: "Laufband", centre, color, ink: style.color, leftwards, turn: 0.0 };
    if values.text("bands") == "cross" {
        let other = mixed(style.color, readable_on(style.color), 0.12);
        let back = Band { name: "Laufband hinten", color: other, ink: readable_on(other), leftwards: !leftwards, turn: SLANT, ..front };
        band(stage, &style, &piece, &back, seconds, cycles);
        band(stage, &style, &piece, &Band { turn: -SLANT, ..front }, seconds, cycles);
    } else {
        band(stage, &style, &piece, &front, seconds, cycles);
    }
    Ok(seconds)
}
