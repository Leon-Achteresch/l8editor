use l8engine_keyframe::Justify;
use l8engine_project::{ItemId, MatteKind};

use super::keys::{BACK, Curve, OUT, SOFT, key};
use super::sound::Sound;
use super::stage::{Area, Handle, INK, Lettering, PAPER, Stage, readable_on};
use super::values::{Values, shown};
use super::words::{tidy, width_of};

const MISMATCH: f64 = 1.35;
const NEARLY: f64 = 0.85;
const COVERED: f64 = 1.01;

fn lasting(stage: &mut Stage, items: &[ItemId], wanted: f64) -> f64 {
    let shortest = items
        .iter()
        .filter_map(|item| stage.project.item(*item)?.duration())
        .map(|length| length.seconds())
        .filter(|length| *length > 0.0)
        .fold(f64::INFINITY, f64::min);
    if shortest + stage.frame() / 2.0 < wanted {
        stage.notes.push(format!("Das gewählte Video ist nur {} s lang, deshalb endet das Add-on früher.", shown((shortest * 10.0).round() / 10.0)));
        return stage.snap(shortest).max(stage.frame());
    }
    wanted
}

fn pill(stage: &mut Stage, values: &Values, text: &str, at: [f64; 2], size: f64, justify: Justify) -> [Handle; 2] {
    let style = Lettering { font: values.text("font"), size, color: PAPER, justify: Justify::Center, bold: true };
    let size = (size * stage.safe.width * 0.8 / width_of(&style, text, size).max(1.0)).min(size);
    let (width, height) = (width_of(&style, text, size) + size * 1.3, size * 1.9);
    let x = match justify {
        Justify::Left => at[0],
        Justify::Right => at[0] - width,
        _ => (at[0] - width / 2.0).max(stage.safe.x).min(stage.safe.right() - width),
    };
    let area = Area::new(x, at[1], width, height);
    let block = stage.block("Fläche", area, height / 2.0, INK);
    let back = stage.shape(&format!("{text} Fläche"), vec![block]);
    stage.set(back, "transform/opacity", &[78.0]);
    [back, stage.text(text, Lettering { size, ..style }.doc(text), [area.center()[0], area.center()[1] + size * 0.36])]
}

pub fn compare(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    let items: Vec<ItemId> = ["before", "after"].into_iter().filter_map(|id| values.picture(id)).collect();
    let seconds = lasting(stage, &items, values.number("duration"));
    let whole = Area::new(0.0, 0.0, stage.width, stage.height);
    let (width, height) = (stage.width, stage.height);
    stage.picture("Vorher", values.picture("before"), whole, 0.0);
    let after = stage.picture("Nachher", values.picture("after"), whole, 0.0);
    let thick = stage.px(9.0);
    let block = stage.block("Maske", Area::new(0.0, 0.0, width * 1.2, height), 0.0, PAPER);
    let matte = stage.shape("Schieber-Maske", vec![block]);
    let color = values.color("color");
    let line = stage.block("Linie", Area::new(-thick / 2.0, 0.0, thick, height), 0.0, color);
    let line = stage.shape("Schieber-Linie", vec![line]);
    let across = stage.px(104.0);
    let grip = Area::new(-across / 2.0, stage.safe.center()[1] - across / 2.0, across, across);
    let knob = stage.oval("Griff", grip, color);
    let arrow = across * 0.17;
    let arrows: Vec<_> = [-1.0, 1.0]
        .into_iter()
        .map(|side| {
            let [_, y] = grip.center();
            let points = [[side * across * 0.32, y], [side * across * 0.13, y - arrow], [side * across * 0.13, y + arrow]];
            stage.outline("Pfeil", l8engine_keyframe::ShapePath::polygon(&points, true), readable_on(color))
        })
        .collect();
    let knob = stage.shape("Schieber-Griff", arrows.into_iter().chain([knob]).collect());
    let null = stage.gather("Schieber", &[matte, line, knob], [0.0, 0.0]);
    stage.matte(after, matte, MatteKind::Alpha);
    let rest = if values.text("rest") == "after" { -0.02 } else { 0.5 };
    let stops = [(0.0, 1.02), (0.1, 1.02), (0.42, 0.16), (0.7, 0.84), (0.9, rest)];
    let keys: Vec<_> = stops.into_iter().map(|(at, x)| key(seconds * at, &[width * x, 0.0], SOFT)).collect();
    stage.keys(null, "transform/position", &keys);
    if values.on("labels") {
        let size = stage.px(44.0);
        let [left, right, top] = [stage.safe.x, stage.safe.right(), stage.safe.y];
        for (id, x, justify) in [("beforeLabel", left, Justify::Left), ("afterLabel", right, Justify::Right)] {
            let text = tidy(values.text(id)).replace('\n', " ");
            if !text.is_empty() {
                for part in pill(stage, values, &text, [x, top], size, justify) {
                    stage.fade_in(part, 0.0, 0.3);
                }
            }
        }
    }
    Ok(seconds)
}

pub fn carousel(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let mut items: Vec<Option<ItemId>> = values.pictures("pictures").into_iter().map(Some).collect();
    items.resize(items.len().max(3), None);
    let (curve, travel) = match values.text("style") {
        "whip" => (OUT, 0.42),
        "calm" => (SOFT, 0.9),
        _ => (BACK, 0.62),
    };
    let hold = values.number("hold");
    let step = hold + travel;
    let safe = stage.safe;
    let height = safe.height * 0.84;
    let width = (safe.width * 0.96).min(height * 1.5);
    let radius = if values.on("round") { stage.px(44.0) } else { 0.0 };
    let gap = width * 1.08;
    let centre = safe.center();
    let mut cards = Vec::new();
    for (index, item) in items.iter().enumerate() {
        let area = Area::new(centre[0] - width / 2.0 + gap * index as f64, centre[1] - height / 2.0, width, height);
        let card = stage.picture(&format!("Bild {}", index + 1), *item, area, radius);
        let arrives = step * index as f64;
        stage.play(card, arrives);
        let full = stage.scale_of(card);
        let small = full * 0.86;
        let mut keys = vec![key(arrives, &[small, small], curve), key(arrives + travel, &[full, full], Curve::Linear)];
        if index + 1 < items.len() {
            let leaves = arrives + travel + hold;
            keys.extend([key(leaves, &[full, full], curve), key(leaves + travel, &[small, small], Curve::Linear)]);
        }
        stage.keys(card, "transform/scale", &keys);
        stage.blur_motion(card);
        cards.push(card);
    }
    let null = stage.gather("Karussell", &cards, [0.0, 0.0]);
    let mut keys = Vec::new();
    for index in 0..items.len() {
        let from = step * index as f64;
        let at = |place: f64| [-gap * place, 0.0];
        keys.push(key(from, &at(index as f64 - 1.0), curve));
        keys.push(key(from + travel, &at(index as f64), Curve::Hold));
    }
    stage.keys(null, "transform/position", &keys);
    stage.blur_motion(null);
    Ok(step * items.len() as f64)
}

pub fn zoom(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    let item = values.picture("picture");
    let items: Vec<ItemId> = item.into_iter().collect();
    let seconds = lasting(stage, &items, values.number("duration"));
    let (width, height) = (stage.width, stage.height);
    let [wide, tall] = item.and_then(|item| stage.project.item(item)?.dimensions()).map_or([width, height], |(w, h)| [f64::from(w), f64::from(h)]);
    let shape = (wide / tall) / (width / height);
    let framed = !(1.0 / MISMATCH..=MISMATCH).contains(&shape);
    let cover = (width / wide).max(height / tall);
    let fit = if framed { (width / wide).min(height / tall) } else { cover };
    stage.fill("Hintergrund", INK);
    let shown = [wide * fit, tall * fit];
    let picture = stage.picture("Bild", item, Area::new((width - shown[0]) / 2.0, (height - shown[1]) / 2.0, shown[0], shown[1]), 0.0);
    let wanted = values.number("zoom") * fit;
    let close = if framed && wanted < cover * NEARLY { wanted.max(cover * 0.6) } else { wanted.max(cover * COVERED) };
    let [px, py] = values.point("point");
    let safe = stage.safe.center();
    let settle = |focus: f64, side: f64, length: f64, target: f64| {
        let half = length * close / 2.0;
        let wanted = target - (focus - 0.5) * length * close;
        if half * 2.0 <= side { side / 2.0 } else { wanted.clamp(side - half, half) }
    };
    let to = [settle(px, width, wide, safe[0]), settle(py, height, tall, safe[1])];
    let middle = [width / 2.0, height / 2.0];
    let travel = (seconds * 0.22).min(0.8);
    let begin = (seconds * 0.12).min(0.5);
    let landed = begin + travel;
    let leaves = seconds - travel - (seconds * 0.06).min(0.25);
    let back = values.on("back") && leaves > landed;
    let (small, large) = (fit * 100.0, close * 100.0);
    let mut sizes = vec![key(begin, &[small, small], SOFT), key(landed, &[large, large], Curve::Linear)];
    let mut places = vec![key(begin, &middle, SOFT), key(landed, &to, Curve::Linear)];
    if back {
        sizes.extend([key(leaves, &[large, large], SOFT), key(leaves + travel, &[small, small], Curve::Linear)]);
        places.extend([key(leaves, &to, SOFT), key(leaves + travel, &middle, Curve::Linear)]);
    }
    stage.keys(picture, "transform/scale", &sizes);
    stage.keys(picture, "transform/position", &places);
    stage.blur_motion(picture);
    let gone = if back { leaves } else { seconds };
    let spot = [to[0] + (px - 0.5) * wide * close, to[1] + (py - 0.5) * tall * close];
    let across = stage.px(430.0).min(stage.safe.width * 0.7);
    if values.text("mark") == "circle" {
        let area = Area::new(spot[0] - across / 2.0, spot[1] - across / 2.0, across, across);
        let line = super::numbers::ring_line(stage, "Kreis", area, stage.px(14.0), values.color("color"));
        super::numbers::fill_ring(stage, line, 1.0, landed - 0.1, landed + 0.4, SOFT);
        stage.show(line, landed - 0.1, gone);
        if back {
            stage.fade_out(line, gone, 0.15);
        }
    }
    let caption = tidy(values.text("caption")).replace('\n', " ");
    if !caption.is_empty() {
        let size = stage.px(50.0);
        let below = spot[1] + across / 2.0 + size;
        let y = if below + size * 2.0 > stage.safe.bottom() { spot[1] - across / 2.0 - size * 2.9 } else { below }.max(stage.safe.y);
        for part in pill(stage, values, &caption, [spot[0], y], size, Justify::Center) {
            stage.fade_in(part, landed + 0.2, 0.25);
            stage.show(part, landed + 0.2, gone);
            if back {
                stage.fade_out(part, gone, 0.15);
            }
        }
    }
    Ok(seconds)
}
