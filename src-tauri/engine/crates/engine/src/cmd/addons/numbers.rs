use l8engine_keyframe::{Justify, Value as KV};
use serde_json::json;

use super::highlight::{centre_of, panel};
use super::keys::{Curve, OUT, SOFT, key};
use super::sound::Sound;
use super::stage::{Area, Handle, INK, Lettering, PAPER, Stage, mixed, readable_on, runs_right_to_left};
use super::values::{Values, shown};
use super::words::{pages, tidy, width_of};

const SETTLE: f64 = 0.25;
const TRIM: &str = "contents/group/contents/trim/end";

pub fn percent(text: &str) -> Option<f64> {
    let before = text.split_once('%')?.0.trim_end();
    let start = before
        .rfind(|c: char| !(c.is_ascii_digit() || matches!(c, '.' | ',')))
        .map_or(0, |index| index + before.get(index..).and_then(|rest| rest.chars().next()).map_or(1, char::len_utf8));
    before.get(start..)?.replace(',', ".").parse().ok()
}

pub fn count_up(stage: &mut Stage, text: Handle, from: f64, seconds: f64) {
    stage.enter(text, "counter", json!({"time": from, "duration": seconds}));
}

fn faint(color: [f64; 4]) -> [f64; 4] {
    if readable_on(color) == INK { mixed(color, INK, 0.75) } else { mixed(color, PAPER, 0.75) }
}

pub fn ring_line(stage: &mut Stage, name: &str, area: Area, width: f64, color: [f64; 4]) -> Handle {
    let mut line = stage.oval_line(name, area, color, width);
    let trim = stage.trim(100.0);
    if let Some(contents) = line.group_mut("contents") {
        contents.children.insert(1, trim.into());
    }
    stage.shape(name, vec![line])
}

fn ring(stage: &mut Stage, area: Area, width: f64, color: [f64; 4]) -> [Handle; 2] {
    let track = stage.oval_line("Spur", area, color, width);
    let back = stage.shape("Ring Spur", vec![track]);
    stage.set(back, "transform/opacity", &[24.0]);
    [back, ring_line(stage, "Ring", area, width, color)]
}

pub fn fill_ring(stage: &mut Stage, ring: Handle, share: f64, from: f64, to: f64, curve: Curve) {
    stage.keys(ring, TRIM, &[key(from, &[0.0], curve), key(to, &[share * 100.0], Curve::Linear)]);
}

pub fn counter(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    let figure = tidy(values.text("number")).replace('\n', " ");
    if !figure.chars().any(|c| c.is_ascii_digit()) {
        return Err("„Zahl“ braucht mindestens eine Ziffer, zum Beispiel 10.000 oder 98 %.".into());
    }
    stage.backdrop(values);
    let graphic = values.text("graphic").to_string();
    let share = percent(&figure).unwrap_or(values.number("fill")).clamp(0.0, 100.0) / 100.0;
    let seconds = values.number("duration");
    let ends = seconds + SETTLE + values.number("hold");
    let style = stage.lettering(values, stage.px(210.0));
    let ringed = graphic == "ring";
    let across = stage.px(620.0).min(stage.safe.height * 0.62);
    let room = if ringed { across * 0.7 } else { stage.safe.width * 0.88 };
    let size = (style.size * room / width_of(&style, &figure, style.size).max(1.0)).min(style.size);
    let label = tidy(values.text("label")).replace('\n', " ");
    let small = Lettering { size: stage.px(58.0), color: mixed(style.color, readable_on(style.color), 0.12), ..style };
    let below = pages(&small, &label, [stage.safe.width * 0.84, small.size * 2.6], [small.size * 0.55, small.size]).into_iter().next();
    let (main, gap) = (if ringed { across } else { size * 1.05 }, stage.px(if ringed { 46.0 } else { 30.0 }));
    let bar = if graphic == "bar" { stage.px(26.0) + gap } else { 0.0 };
    let text = below.as_ref().map_or(0.0, |page| page.bounds.height + gap);
    let whole = main + bar + text;
    let padding = if stage.backing(values) == "panel" { stage.px(64.0) } else { 0.0 };
    let centre = centre_of(stage, values.text("place"), whole + 2.0 * padding);
    let top = centre[1] - whole / 2.0;
    let wide = below.as_ref().map_or(0.0, |page| page.bounds.width).max(if ringed { across } else { width_of(&style, &figure, size) }).max(if bar > 0.0 {
        stage.safe.width * 0.7
    } else {
        0.0
    });
    let mut parts: Vec<Handle> = panel(stage, values, Area::new(centre[0] - wide / 2.0, top, wide, whole).grown(padding, padding)).into_iter().collect();
    if ringed {
        let area = Area::new(centre[0] - across / 2.0, top, across, across).grown(-stage.px(20.0), -stage.px(20.0));
        let [back, line] = ring(stage, area, stage.px(38.0), values.color("color"));
        fill_ring(stage, line, share, 0.0, seconds, SOFT);
        parts.extend([back, line]);
    }
    let middle = [centre[0], top + main / 2.0];
    let number = stage.text("Zahl", Lettering { size, ..style }.doc(&figure), [middle[0], middle[1] + size * 0.36]);
    count_up(stage, number, 0.0, seconds);
    parts.push(number);
    if bar > 0.0 {
        let area = Area::new(centre[0] - wide / 2.0, top + main + gap, wide, stage.px(26.0));
        parts.extend(filled_bar(stage, "Balken", area, share, [0.0, seconds], values.color("color")));
    }
    if let Some(page) = below {
        let at = [centre[0], top + whole - page.bounds.height - page.bounds.y];
        parts.push(stage.text("Beschriftung", Lettering { size: page.size, ..small }.boxed(&page.text, page.box_size[0], page.box_size[1]), at));
    }
    if stage.backing(values) == "shadow" {
        stage.shadow(number, 55.0);
    }
    for part in parts {
        stage.fade_in(part, 0.0, SETTLE);
    }
    Ok(ends)
}

pub fn filled_bar(stage: &mut Stage, name: &str, area: Area, share: f64, span: [f64; 2], color: [f64; 4]) -> [Handle; 2] {
    let radius = area.height / 2.0;
    let track = stage.block(name, area, radius, color);
    let back = stage.shape(&format!("{name} Spur"), vec![track]);
    stage.set(back, "transform/opacity", &[24.0]);
    let fill = stage.block(name, area, radius, color);
    let front = stage.shape(name, vec![fill]);
    if let Some(property) = stage.layer(front).and_then(|layer| layer.props.prop_mut("contents/group/contents/rect/roundness")) {
        property.value = KV::Scalar(radius);
    }
    stage.grow_bar(front, area, share, span[0], span[1], SOFT);
    [back, front]
}

pub fn measured(value: f64, unit: &str) -> String {
    let unit = unit.trim();
    let glued = unit.is_empty() || (unit.chars().count() == 1 && unit.chars().all(char::is_alphabetic));
    format!("{}{}{unit}", shown(value), if glued { "" } else { " " })
}

pub fn bars(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let rows: Vec<(String, f64)> = values
        .list("rows")
        .into_iter()
        .filter(|row| !row.text("label").trim().is_empty())
        .map(|row| (tidy(row.text("label")).replace('\n', " "), row.number("value")))
        .collect();
    let most = rows.iter().map(|row| row.1).fold(0.0, f64::max);
    let style = stage.lettering(values, stage.px(50.0));
    let area = stage.safe;
    let padding = if stage.backing(values) == "panel" { stage.px(56.0) } else { 0.0 };
    let width = area.width - 2.0 * padding;
    let heading = Lettering { size: stage.px(68.0), ..style };
    let title = pages(&heading, values.text("title"), [width, heading.size * 2.6], [heading.size * 0.6, heading.size]).into_iter().next();
    let title_height = title.as_ref().map_or(0.0, |page| page.bounds.height + stage.px(36.0));
    let count = rows.len() as f64;
    let step = stage.px(156.0).min((area.height - 2.0 * padding - title_height) / count);
    let whole = title_height + step * count;
    let centre = centre_of(stage, values.text("place"), whole + 2.0 * padding);
    let [left, top] = [centre[0] - width / 2.0, centre[1] - whole / 2.0];
    let mut still: Vec<Handle> = panel(stage, values, Area::new(left, top, width, whole).grown(padding, padding)).into_iter().collect();
    if let Some(page) = title {
        let doc = Lettering { size: page.size, ..heading }.boxed(&page.text, page.box_size[0], page.box_size[1]);
        still.push(stage.text("Überschrift", doc, [centre[0], top - page.bounds.y]));
    }
    for part in still {
        stage.fade_in(part, 0.0, SETTLE);
    }
    let (accent, size) = (values.color("color"), (step * 0.32).min(style.size));
    let mut end = 0.0;
    for (index, (label, value)) in rows.iter().enumerate() {
        let from = 0.25 + index as f64 * 0.22;
        let y = top + title_height + step * index as f64;
        let color = if *value >= most { accent } else { mixed(accent, faint(style.color), 0.55) };
        let line = Lettering { size, ..style };
        let flipped = runs_right_to_left(label);
        let figure = measured(*value, values.text("unit"));
        let (near, far) = (left, left + width);
        let sides = if flipped { [(far, Justify::Right), (near, Justify::Left)] } else { [(near, Justify::Left), (far, Justify::Right)] };
        let room = (width - width_of(&line, &figure, size) - size).max(size);
        let narrow = (size * room / width_of(&line, label, size).max(1.0)).min(size);
        let name = stage.text(label, Lettering { size: narrow, justify: sides[0].1, ..style }.doc(label), [sides[0].0, y + size]);
        let number = stage.text(&format!("Wert {}", index + 1), Lettering { size, justify: sides[1].1, ..style }.doc(&figure), [sides[1].0, y + size]);
        count_up(stage, number, from, 0.9);
        let bar = Area::new(left, y + size * 1.42, width, (step * 0.24).max(2.0));
        let [track, fill] = filled_bar(stage, &format!("Balken {}", index + 1), bar, if most > 0.0 { value / most } else { 0.0 }, [from, from + 0.9], color);
        for part in [name, number, track] {
            stage.fade_in(part, from, SETTLE);
        }
        stage.show(fill, from, f64::MAX);
        end = from + 0.9;
    }
    Ok(end + values.number("hold"))
}

fn progress_label(stage: &mut Stage, values: &Values, at: [f64; 2], size: f64, justify: Justify) {
    let expression = match values.text("label") {
        "percent" => "Math.round(100 * time / Math.max(thisComp.duration - thisComp.frameDuration, thisComp.frameDuration)) + \" %\"",
        "seconds" => "var s = Math.max(0, Math.ceil(thisComp.duration - time)); Math.floor(s / 60) + \":\" + (\"0\" + s % 60).slice(-2)",
        _ => return,
    };
    let style = Lettering { size, justify, ..stage.lettering(values, size) };
    let sample = if values.text("label") == "percent" { "0 %" } else { "0:00" };
    let text = stage.text("Anzeige", style.doc(sample), at);
    stage.expression(text, "text/sourceText", expression);
    if stage.overlay {
        stage.shadow(text, 55.0);
    }
}

pub fn progress(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let seconds = if stage.overlay { stage.whole } else { values.number("duration") };
    let color = values.color("color");
    let safe = stage.safe;
    if values.text("style") == "ring" {
        let across = stage.px(150.0);
        let y = centre_of(stage, values.text("place"), across)[1];
        let area = Area::new(safe.right() - across, y - across / 2.0, across, across);
        let [_, line] = ring(stage, area.grown(-stage.px(10.0), -stage.px(10.0)), stage.px(18.0), color);
        fill_ring(stage, line, 1.0, 0.0, seconds - stage.frame(), Curve::Linear);
        progress_label(stage, values, [area.center()[0], y + stage.px(13.0)], stage.px(36.0), Justify::Center);
        return Ok(seconds);
    }
    let height = stage.px(16.0);
    let count = if values.text("style") == "parts" { values.number("parts").round().max(1.0) as usize } else { 1 };
    let label = values.text("label") != "none";
    let y = centre_of(stage, values.text("place"), height)[1];
    let gap = stage.px(12.0);
    let width = (safe.width - gap * (count - 1) as f64) / count as f64;
    let last = seconds - stage.frame();
    for index in 0..count {
        let area = Area::new(safe.x + (width + gap) * index as f64, y - height / 2.0, width, height);
        let name = if count > 1 { format!("Abschnitt {}", index + 1) } else { "Balken".into() };
        let [_, fill] = filled_bar(stage, &name, area, 1.0, [0.0, 1.0], color);
        let (from, to) = (last * index as f64 / count as f64, last * (index + 1) as f64 / count as f64);
        stage.grow_bar(fill, area, 1.0, from, to, Curve::Linear);
        stage.show(fill, from, f64::MAX);
    }
    if label {
        let size = stage.px(38.0);
        let below = if values.text("place") == "bottom" { -height * 1.4 } else { height + size };
        progress_label(stage, values, [safe.right(), y + below], size, Justify::Right);
    }
    Ok(seconds)
}

pub fn shares(votes: &[f64]) -> Vec<f64> {
    let total: f64 = votes.iter().sum();
    if total <= 0.0 {
        return vec![0.0; votes.len()];
    }
    let exact: Vec<f64> = votes.iter().map(|vote| vote / total * 100.0).collect();
    let mut whole: Vec<f64> = exact.iter().map(|share| share.floor()).collect();
    let mut order: Vec<usize> = (0..votes.len()).collect();
    order.sort_by(|a, b| (exact[*b] - whole[*b]).total_cmp(&(exact[*a] - whole[*a])));
    let left = (100.0 - whole.iter().sum::<f64>()).round() as usize;
    for index in order.into_iter().take(left) {
        whole[index] += 1.0;
    }
    whole
}

pub fn poll(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let rows: Vec<(String, f64)> = values
        .list("options")
        .into_iter()
        .filter(|row| !row.text("text").trim().is_empty())
        .map(|row| (tidy(row.text("text")).replace('\n', " "), row.number("share")))
        .collect();
    let parts = shares(&rows.iter().map(|row| row.1).collect::<Vec<_>>());
    let best = parts.iter().copied().fold(0.0, f64::max);
    let color = values.color("color");
    let base = Lettering { font: values.text("font"), size: stage.px(76.0), color: PAPER, justify: Justify::Center, bold: true };
    let padding = stage.px(56.0);
    let width = stage.safe.width - 2.0 * padding;
    let question = pages(&base, values.text("question"), [width, base.size * 3.9], [base.size * 0.5, base.size]).into_iter().next().ok_or("„Frage“ fehlt.")?;
    let count = rows.len() as f64;
    let head = question.bounds.height + stage.px(44.0);
    let step = stage.px(136.0).min((stage.safe.height - 2.0 * padding - head) / count);
    let height = step * 0.82;
    let whole = head + step * count - (step - height);
    let centre = centre_of(stage, values.text("place"), whole + 2.0 * padding);
    let [left, top] = [centre[0] - width / 2.0, centre[1] - whole / 2.0];
    let card = stage.block("Karte", Area::new(left, top, width, whole).grown(padding, padding), stage.px(48.0), INK);
    let card = stage.shape("Karte", vec![card]);
    stage.set(card, "transform/opacity", &[90.0]);
    let doc = Lettering { size: question.size, ..base }.boxed(&question.text, question.box_size[0], question.box_size[1]);
    let title = stage.text("Frage", doc, [centre[0], top - question.bounds.y]);
    let mut gathered = vec![card, title];
    let result = 0.9 + 0.12 * count + values.number("wait");
    for (index, ((label, _), share)) in rows.iter().zip(&parts).enumerate() {
        let area = Area::new(left, top + head + step * index as f64, width, height);
        let radius = stage.px(26.0).min(height / 2.0);
        let track = stage.block("Feld", area, radius, mixed(INK, PAPER, 0.16));
        let track = stage.shape(&format!("Antwort {} Feld", index + 1), vec![track]);
        let win = *share >= best && best > 0.0;
        let fill = stage.block("Ergebnis", area, radius, if win { color } else { mixed(INK, PAPER, 0.34) });
        let fill = stage.shape(&format!("Antwort {} Ergebnis", index + 1), vec![fill]);
        stage.grow_bar(fill, area, share / 100.0, result, result + 0.9, OUT);
        stage.show(fill, result, f64::MAX);
        let size = height * 0.4;
        let line = Lettering { size, ..base };
        let flipped = runs_right_to_left(label);
        let inset = stage.px(34.0);
        let ends = [(area.x + inset, Justify::Left), (area.right() - inset, Justify::Right)];
        let [start, finish] = if flipped { [ends[1], ends[0]] } else { ends };
        let room = width - 2.0 * inset - width_of(&line, "100 %", size) - size * 0.6;
        let narrow = (size * room / width_of(&line, label, size).max(1.0)).min(size);
        let baseline = area.center()[1] + size * 0.36;
        let name = stage.text(&format!("Antwort {}", index + 1), Lettering { size: narrow, justify: start.1, ..base }.doc(label), [start.0, baseline]);
        let number = stage.text(
            &format!("Prozent {}", index + 1),
            Lettering { size, justify: finish.1, ..base }.doc(&format!("{} %", shown(*share))),
            [finish.0, baseline],
        );
        count_up(stage, number, result, 0.9);
        stage.show(number, result, f64::MAX);
        for part in [track, name] {
            stage.fade_in(part, 0.3 + 0.12 * index as f64, 0.25);
        }
        for part in [fill, number] {
            stage.fade_in(part, result, 0.15);
        }
        gathered.extend([track, name, fill, number]);
    }
    let null = stage.gather("Abstimmung", &gathered, centre);
    stage.arrive("pop", null, &[card, title], centre, 0.0);
    Ok(result + 0.9 + values.number("hold"))
}
