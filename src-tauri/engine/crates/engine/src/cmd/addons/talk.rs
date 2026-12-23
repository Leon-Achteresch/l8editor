use l8engine_keyframe::Justify;
use l8engine_project::ItemId;

use super::highlight::centre_of;
use super::keys::{BACK, Curve, SOFT, key};
use super::sound::Sound;
use super::stage::{Area, Handle, INK, Lettering, PAPER, Stage, mixed, readable_on, runs_right_to_left};
use super::values::Values;
use super::words::{Page, pages, split, tidy};

const DOTS: f64 = 0.75;
const POP: f64 = 0.32;
const SCROLL: f64 = 0.32;

#[derive(Clone, Copy)]
struct Look {
    card: [f64; 4],
    ink: [f64; 4],
    soft: [f64; 4],
}

fn look(values: &Values) -> Look {
    if values.text("look") == "dark" {
        Look { card: [0.11, 0.11, 0.14, 1.0], ink: PAPER, soft: [0.2, 0.2, 0.25, 1.0] }
    } else {
        Look { card: PAPER, ink: INK, soft: [0.92, 0.92, 0.94, 1.0] }
    }
}

fn initial(name: &str) -> String {
    name.chars().find(|c| c.is_alphanumeric()).map(|c| c.to_uppercase().collect()).unwrap_or_else(|| "?".into())
}

pub fn avatar(stage: &mut Stage, values: &Values, picture: Option<ItemId>, area: Area, name: &str) -> Vec<Handle> {
    let color = values.color("color");
    if let Some(item) = picture {
        let image = stage.picture("Bild", Some(item), area, area.width / 2.0);
        stage.play(image, 0.0);
        return vec![image];
    }
    let circle = stage.oval("Kreis", area, color);
    let size = area.width * 0.5;
    let style = Lettering { font: values.text("font"), size, color: readable_on(color), justify: Justify::Center, bold: true };
    let [x, y] = area.center();
    vec![stage.shape("Bild", vec![circle]), stage.text("Anfangsbuchstabe", style.doc(&initial(name)), [x, y + size * 0.36])]
}

fn boxed(stage: &mut Stage, name: &str, style: &Lettering, page: &Page, left: f64, top: f64) -> Handle {
    let doc = Lettering { size: page.size, ..*style }.boxed(&page.text, page.box_size[0], page.box_size[1]);
    let at = [left - page.bounds.x, top - page.bounds.y];
    stage.text(name, doc, at)
}

struct Bubble {
    page: Page,
    mine: bool,
    area: Area,
    shown: f64,
    typed: Option<f64>,
}

fn reading(text: &str, pace: f64) -> f64 {
    (0.55 + split(text).len() as f64 * 0.24).min(4.0) * pace
}

fn bubbles(stage: &Stage, values: &Values, style: &Lettering, top: f64) -> (Vec<Bubble>, f64) {
    let pace = match values.text("pace") {
        "slow" => 1.5,
        "fast" => 0.6,
        _ => 1.0,
    };
    let (pad_x, pad_y, gap) = (style.size * 0.7, style.size * 0.42, style.size * 0.34);
    let widest = stage.safe.width * 0.76 - 2.0 * pad_x;
    let mut y = top;
    let mut at = 0.35;
    let mut side = None;
    let mut found = Vec::new();
    for row in values.list("messages").into_iter().filter(|row| !row.text("text").trim().is_empty()) {
        let mine = row.text("side") == "me";
        let room = [widest, stage.safe.height * 0.7];
        let Some(page) = pages(style, row.text("text"), room, [style.size * 0.45, style.size]).into_iter().next() else { continue };
        if side.is_some_and(|before| before != mine) {
            y += gap;
        }
        side = Some(mine);
        let (width, height) = (page.bounds.width + 2.0 * pad_x, page.bounds.height + 2.0 * pad_y);
        let x = if mine { stage.safe.right() - width } else { stage.safe.x };
        let typed = (values.on("typing") && !mine).then_some(at);
        let shown = at + if typed.is_some() { DOTS * pace } else { 0.0 };
        at = shown + reading(&page.text, pace);
        found.push(Bubble { area: Area::new(x, y, width, height), page, mine, shown, typed });
        y += height + gap;
    }
    (found, at)
}

fn dots(stage: &mut Stage, bubble: &Bubble, from: f64, size: f64, color: [f64; 4], ink: [f64; 4]) -> Vec<Handle> {
    let area = Area { width: size * 2.6, height: size * 1.5, ..bubble.area };
    let block = stage.block("Blase", area, size * 0.75, color);
    let back = stage.shape("Tipp-Blase", vec![block]);
    let mut parts = vec![back];
    for index in 0..3 {
        let across = size * 0.32;
        let x = area.x + area.width * (0.27 + 0.23 * index as f64) - across / 2.0;
        let dot = stage.oval("Punkt", Area::new(x, area.center()[1] - across / 2.0, across, across), mixed(ink, color, 0.35));
        let dot = stage.shape(&format!("Tipp-Punkt {}", index + 1), vec![dot]);
        let start = from + 0.1 * index as f64;
        let lift = -size * 0.22;
        let hops: Vec<_> = (0..3)
            .flat_map(|hop| [key(start + 0.44 * f64::from(hop), &[0.0, 0.0], SOFT), key(start + 0.44 * f64::from(hop) + 0.2, &[0.0, lift], SOFT)])
            .collect();
        stage.keys(dot, "transform/position", &hops);
        parts.push(dot);
    }
    for part in &parts {
        stage.show(*part, from, bubble.shown);
    }
    parts
}

pub fn chat(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let look = look(values);
    let style = Lettering {
        font: values.text("font"),
        size: stage.px(if stage.height > stage.width * 1.5 { 56.0 } else { 48.0 }),
        color: look.ink,
        justify: Justify::Left,
        bold: false,
    };
    let name = tidy(values.text("name")).replace('\n', " ");
    let safe = stage.safe;
    let head = if name.is_empty() { 0.0 } else { stage.px(124.0) };
    let (mut list, over) = bubbles(stage, values, &style, safe.y + head);
    let free = list.last().map_or(0.0, |bubble| (safe.bottom() - bubble.area.bottom()).max(0.0) / 2.0);
    let top = safe.y + free;
    list.iter_mut().for_each(|bubble| bubble.area.y += free);
    let end = over + values.number("hold");
    let mut moved: Vec<Handle> = Vec::new();
    let mut scroll = 0.0;
    let mut stops = vec![key(0.0, &[0.0, 0.0], SOFT)];
    let mut shifts = vec![(0.0, 0.0)];
    for bubble in &list {
        let begin = bubble.typed.unwrap_or(bubble.shown);
        let wanted = (bubble.area.bottom() - safe.bottom()).max(scroll);
        if wanted > scroll {
            stops.push(key(begin, &[0.0, -scroll], SOFT));
            stops.push(key(begin + SCROLL, &[0.0, -wanted], SOFT));
            shifts.push((begin, wanted));
            scroll = wanted;
        }
    }
    let mine = values.color("color");
    for (index, bubble) in list.iter().enumerate() {
        let color = if bubble.mine {
            mine
        } else if values.text("look") == "dark" {
            look.soft
        } else {
            look.card
        };
        let ink = if bubble.mine { readable_on(mine) } else { look.ink };
        let mut parts = Vec::new();
        if let Some(from) = bubble.typed {
            parts.extend(dots(stage, bubble, from, style.size, color, ink));
        }
        let block = stage.block("Blase", bubble.area, stage.px(38.0), color);
        let back = stage.shape(&format!("Blase {}", index + 1), vec![block]);
        let line = Lettering { color: ink, justify: if runs_right_to_left(&bubble.page.text) { Justify::Right } else { Justify::Left }, ..style };
        let aligned = realigned(&line, &bubble.page);
        let text = boxed(stage, &format!("Nachricht {}", index + 1), &line, &aligned, bubble.area.x + style.size * 0.7, bubble.area.y + style.size * 0.42);
        let corner = [if bubble.mine { bubble.area.right() } else { bubble.area.x }, bubble.area.bottom()];
        for part in [back, text] {
            stage.pivot(part, corner);
            stage.keys(part, "transform/scale", &[key(bubble.shown, &[55.0, 55.0], BACK), key(bubble.shown + POP, &[100.0, 100.0], Curve::Linear)]);
            stage.fade_in(part, bubble.shown, 0.12);
            stage.show(part, bubble.shown, f64::MAX);
            if let Some((when, _)) = shifts.iter().find(|(_, shift)| bubble.area.y - shift < top + head - 1.0) {
                stage.fade_out(part, when + SCROLL, SCROLL * 0.8);
            }
        }
        parts.extend([back, text]);
        moved.extend(parts);
    }
    let null = stage.gather("Verlauf", &moved, [0.0, 0.0]);
    if stops.len() > 1 {
        stage.keys(null, "transform/position", &stops);
    }
    if head > 0.0 {
        header(stage, values, &name, look, Area::new(safe.x, top, safe.width, head));
    }
    Ok(end)
}

fn realigned(style: &Lettering, page: &Page) -> Page {
    let width = page.bounds.width + 2.0;
    pages(style, &page.text, [width.max(page.bounds.width), page.box_size[1] * 1.5], [page.size, page.size])
        .into_iter()
        .next()
        .filter(|again| again.box_size[1] <= page.box_size[1] + 0.5)
        .unwrap_or_else(|| page.clone())
}

fn header(stage: &mut Stage, values: &Values, name: &str, look: Look, safe: Area) {
    let across = safe.height * 0.68;
    let style = Lettering { font: values.text("font"), size: stage.px(46.0), color: look.ink, justify: Justify::Left, bold: true };
    let width = super::words::width_of(&style, name, style.size);
    let shrink = ((safe.width - across - stage.px(70.0)) / width.max(1.0)).min(1.0);
    let pill = Area::new(safe.x, safe.y, across + width * shrink + stage.px(62.0), across + stage.px(16.0));
    let block = stage.block("Kopf", pill, pill.height / 2.0, look.card);
    let back = stage.shape("Kopf", vec![block]);
    let circle = Area::new(safe.x + stage.px(8.0), safe.y + stage.px(8.0), across, across);
    let mut parts = vec![back];
    parts.extend(avatar(stage, values, None, circle, name));
    let size = style.size * shrink;
    parts.push(stage.text("Name", Lettering { size, ..style }.doc(name), [circle.right() + stage.px(20.0), circle.center()[1] + size * 0.36]));
    for part in parts {
        stage.fade_in(part, 0.0, 0.25);
    }
}

pub fn comment(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let look = look(values);
    let seconds = values.number("duration");
    let padding = stage.px(44.0);
    let across = stage.px(108.0);
    let gap = stage.px(28.0);
    let widest = stage.safe.width.min(stage.px(960.0));
    let inner = widest - 2.0 * padding - across - gap;
    let name = tidy(values.text("name")).replace('\n', " ");
    let flipped = runs_right_to_left(values.text("text"));
    let justify = if flipped { Justify::Right } else { Justify::Left };
    let style = Lettering { font: values.text("font"), size: stage.px(54.0), color: look.ink, justify, bold: true };
    let page =
        pages(&style, values.text("text"), [inner, stage.safe.height * 0.7], [style.size * 0.45, style.size]).into_iter().next().ok_or("„Kommentar“ fehlt.")?;
    let small = Lettering { size: stage.px(38.0), color: mixed(look.ink, look.card, 0.4), ..style };
    let head = if name.is_empty() { 0.0 } else { small.size * 1.5 };
    let height = (page.bounds.height + head).max(across) + 2.0 * padding;
    let centre = centre_of(stage, values.text("place"), height);
    let card = Area::new(centre[0] - widest / 2.0, centre[1] - height / 2.0, widest, height);
    let block = stage.block("Karte", card, stage.px(44.0), look.card);
    let back = stage.shape("Karte", vec![block]);
    if stage.overlay {
        stage.shadow(back, 45.0);
    }
    let circle_x = if flipped { card.right() - padding - across } else { card.x + padding };
    let mut parts = vec![back];
    parts.extend(avatar(stage, values, values.picture("picture"), Area::new(circle_x, card.y + padding, across, across), &name));
    let edge = if flipped { circle_x - gap } else { circle_x + across + gap };
    if head > 0.0 {
        let width = super::words::width_of(&small, &name, small.size).max(1.0);
        let size = (small.size * inner / width).min(small.size);
        parts.push(stage.text("Name", Lettering { size, ..small }.doc(&name), [edge, card.y + padding + size]));
    }
    let left = if flipped { edge - page.bounds.width } else { edge };
    let free = card.height - 2.0 * padding - head - page.bounds.height;
    parts.push(boxed(stage, "Kommentar", &style, &page, left, card.y + padding + head + if head > 0.0 { 0.0 } else { free / 2.0 }));
    let null = stage.gather("Kommentar-Karte", &parts, centre);
    stage.arrive(values.text("entrance"), null, &parts, centre, 0.0);
    if values.text("ending") == "fade" {
        for part in parts {
            stage.fade_out(part, seconds, 0.35);
        }
    }
    Ok(seconds)
}

pub fn outro(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    let seconds = values.number("duration");
    stage.backdrop(values);
    if stage.overlay && values.on("cover") {
        let cover = stage.fill("Abdunkeln", INK);
        stage.set(cover, "transform/opacity", &[68.0]);
        stage.fade_in(cover, 0.0, 0.4);
    }
    let safe = stage.safe;
    let title_style = stage.lettering(values, stage.px(104.0));
    let width = safe.width * 0.94;
    let title = pages(&title_style, values.text("title"), [width, title_style.size * 3.9], [title_style.size * 0.45, title_style.size])
        .into_iter()
        .next()
        .ok_or("„Überschrift“ fehlt.")?;
    let [handle, button] = ["handle", "button"].map(|id| tidy(values.text(id)).replace('\n', " "));
    let picture = values.picture("picture");
    let across = if picture.is_some() { stage.px(230.0).min(safe.height * 0.26) } else { 0.0 };
    let small = Lettering { size: stage.px(50.0), color: mixed(title_style.color, readable_on(title_style.color), 0.22), ..title_style };
    let press = Lettering { size: stage.px(58.0), color: readable_on(values.color("color")), ..title_style };
    let gap = stage.px(44.0);
    let heights = [across, title.bounds.height, if handle.is_empty() { 0.0 } else { small.size * 1.2 }, if button.is_empty() { 0.0 } else { press.size * 2.3 }];
    let whole = heights.iter().sum::<f64>() + gap * (heights.iter().filter(|height| **height > 0.0).count() - 1) as f64;
    let scale = (safe.height / whole).min(1.0);
    let centre = safe.center();
    let mut y = centre[1] - whole / 2.0;
    let mut all = Vec::new();
    let mut enter = |stage: &mut Stage, parts: Vec<Handle>, pivot: [f64; 2], at: f64| {
        let null = stage.gather("Gruppe", &parts, pivot);
        stage.arrive("pop", null, &parts, pivot, at);
        all.push(null);
        null
    };
    if let Some(item) = picture {
        let area = Area::new(centre[0] - across / 2.0, y, across, across);
        let image = stage.picture("Bild", Some(item), area, across / 2.0);
        stage.play(image, 0.0);
        enter(stage, vec![image], area.center(), 0.1);
        y += across + gap;
    }
    let doc = Lettering { size: title.size, ..title_style }.boxed(&title.text, title.box_size[0], title.box_size[1]);
    let heading = stage.text("Überschrift", doc, [centre[0], y - title.bounds.y]);
    enter(stage, vec![heading], [centre[0], y + title.bounds.height / 2.0], 0.2);
    y += title.bounds.height + gap;
    let fitted = |style: &Lettering, text: &str, room: f64| (style.size * room / super::words::width_of(style, text, style.size).max(1.0)).min(style.size);
    if !handle.is_empty() {
        let size = fitted(&small, &handle, width);
        let line = stage.text("Dein Name", Lettering { size, ..small }.doc(&handle), [centre[0], y + small.size * 0.95]);
        enter(stage, vec![line], [centre[0], y + small.size * 0.6], 0.35);
        y += small.size * 1.2 + gap;
    }
    if !button.is_empty() {
        let height = press.size * 2.3;
        let size = fitted(&press, &button, width - height);
        let wide = super::words::width_of(&press, &button, size) + height;
        let area = Area::new(centre[0] - wide / 2.0, y, wide, height);
        let block = stage.block("Knopf", area, height / 2.0, values.color("color"));
        let back = stage.shape("Knopf", vec![block]);
        let text = stage.text("Knopf-Text", Lettering { size, ..press }.doc(&button), [centre[0], area.center()[1] + size * 0.36]);
        let null = enter(stage, vec![back, text], area.center(), 0.5);
        press_button(stage, null, seconds, values.on("tap"));
        if values.on("tap") {
            let finger = tap(stage, [area.right() - height * 0.22, area.bottom() - height * 0.12], height * 0.62, seconds);
            all.push(finger);
        }
    }
    let null = stage.gather("Abspann", &all, centre);
    stage.set(null, "transform/scale", &[scale * 100.0, scale * 100.0]);
    Ok(seconds)
}

const PRESS: f64 = 1.45;
const PRESS_AGAIN: f64 = 1.6;

fn presses(seconds: f64) -> Vec<f64> {
    (0..12).map(|index| PRESS + PRESS_AGAIN * f64::from(index)).take_while(|at| at + 0.5 < seconds).collect()
}

fn press_button(stage: &mut Stage, null: Handle, seconds: f64, tapped: bool) {
    let depth = if tapped { 92.0 } else { 106.0 };
    let mut keys = vec![key(0.5, &[72.0, 72.0], BACK), key(0.92, &[100.0, 100.0], Curve::Linear)];
    for at in presses(seconds) {
        keys.extend([key(at, &[100.0, 100.0], SOFT), key(at + 0.12, &[depth, depth], SOFT), key(at + 0.4, &[100.0, 100.0], Curve::Linear)]);
    }
    stage.keys(null, "transform/scale", &keys);
}

fn tap(stage: &mut Stage, at: [f64; 2], across: f64, seconds: f64) -> Handle {
    let area = Area::new(-across / 2.0, -across / 2.0, across, across);
    let dot = stage.oval("Finger", area, PAPER);
    let line = stage.oval_line("Finger Rand", area, INK, across * 0.06);
    let finger = stage.shape("Finger", vec![line, dot]);
    let away = [at[0] + across * 1.2, at[1] + across * 2.2];
    let times = presses(seconds);
    let first = times.first().copied().unwrap_or(PRESS);
    stage.keys(finger, "transform/position", &[key((first - 0.55).max(0.0), &away, SOFT), key(first, &at, Curve::Linear)]);
    let mut keys = vec![key((first - 0.55).max(0.0), &[100.0, 100.0], Curve::Linear)];
    for at in times {
        keys.extend([key(at, &[100.0, 100.0], SOFT), key(at + 0.12, &[78.0, 78.0], SOFT), key(at + 0.4, &[100.0, 100.0], Curve::Linear)]);
    }
    stage.keys(finger, "transform/scale", &keys);
    stage.set(finger, "transform/opacity", &[72.0]);
    stage.fade_in(finger, (first - 0.55).max(0.0), 0.2);
    finger
}
