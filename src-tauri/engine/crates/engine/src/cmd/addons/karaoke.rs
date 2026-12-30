use l8engine_keyframe::Value as KV;

use super::highlight::{Spot, add_animator, centre_of, glide, marker, panel, select_words, size_factor};
use super::sound::Sound;
use super::stage::{Lettering, Stage, readable_on};
use super::values::{Row, Values};
use super::words::{Page, on_frames, pages, split, tidy, weight};

const TEXT: f64 = 74.0;
const LINES: f64 = 2.0;
const LINE: f64 = 1.25;
const SMALLEST: f64 = 0.62;
const ONE_LINE: f64 = 0.78;
const GROWN: f64 = 122.0;
const MOST_WORDS: usize = 12;
const MOST_PARTS: usize = 600;
const TOO_MANY: &str = "Das sind zu viele Untertitel für ein Add-on. Teile sie auf mehrere Add-ons auf.";

struct Cue {
    words: Vec<String>,
    times: Vec<f64>,
}

fn cue(row: Row, caps: bool, until: f64) -> Option<Cue> {
    let text = if caps { row.text("text").to_uppercase() } else { row.text("text").to_string() };
    let text = tidy(&text).replace('\n', " ");
    let words: Vec<String> = split(&text).into_iter().filter_map(|range| text.get(range).map(String::from)).collect();
    let (start, end) = (row.number("start"), row.number("end").min(until));
    if words.is_empty() || end - start < 0.02 {
        return None;
    }
    let total: f64 = words.iter().map(|word| weight(word)).sum();
    let mut done = 0.0;
    let mut times = vec![start];
    for word in &words {
        done += weight(word);
        times.push(start + (end - start) * done / total);
    }
    Some(Cue { words, times })
}

fn cues(values: &Values) -> Vec<Cue> {
    let mut rows = values.list("cues");
    rows.sort_by(|a, b| a.number("start").total_cmp(&b.number("start")));
    let starts: Vec<f64> = rows.iter().map(|row| row.number("start")).collect();
    rows.iter()
        .enumerate()
        .filter_map(|(index, row)| {
            cue(*row, values.on("caps"), starts.get(index + 1).copied().filter(|next| *next > row.number("start")).unwrap_or(f64::INFINITY))
        })
        .collect()
}

fn groups(count: usize, most: usize) -> Vec<std::ops::Range<usize>> {
    let parts = count.div_ceil(most.max(1)).max(1);
    (0..parts).map(|part| count * part / parts..count * (part + 1) / parts).filter(|range| !range.is_empty()).collect()
}

fn show(stage: &mut Stage, values: &Values, style: &Lettering, page: &Page, times: &[f64], (name, follows): (&str, bool)) {
    let (style_name, color) = (values.text("style"), values.color("color"));
    let size = page.size;
    let padding = if stage.backing(values) == "panel" { size } else { 0.0 };
    let centre = centre_of(stage, values.text("place"), page.bounds.height + padding);
    let at = [centre[0], centre[1] - page.bounds.center()[1]];
    let (from, to) = (times.first().copied().unwrap_or(0.0), times.last().copied().unwrap_or(0.0));
    let mut behind: Vec<_> = panel(stage, values, page.bounds.grown(size * 0.55, size * 0.45)).into_iter().collect();
    if style_name == "box" {
        let handle = marker(stage, "block", color, size);
        let spots: Vec<Spot> = page.words.iter().map(|word| Spot { area: word.area.grown(size * 0.12, size * 0.02), line: word.line }).collect();
        glide(stage, handle, &spots, times, false, false);
        behind.push(handle);
    }
    let settle = (0.12f64).min((to - from) / 2.0);
    for part in behind {
        stage.set(part, "transform/position", &at);
        if !follows {
            stage.fade_in(part, from, settle);
        }
        stage.show(part, from, to);
    }
    let text = stage.text(name, Lettering { size, ..*style }.boxed(&page.text, page.box_size[0], page.box_size[1]), at);
    let starts = times.get(..page.words.len()).unwrap_or(times);
    let active = if style_name == "box" { readable_on(color) } else { color };
    let mut animators = vec![add_animator(stage, text, "Aktives Wort", "fillColor", KV::Color(active))];
    if style_name == "grow" {
        stage.set(text, "text/moreOptions/anchorGrouping", &[1.0]);
        stage.set(text, "text/moreOptions/groupingAlignment", &[0.0, -36.0]);
        animators.push(add_animator(stage, text, "Größe", "scale", KV::Vec3([GROWN, GROWN, 100.0])));
    }
    for animator in animators {
        select_words(stage, text, animator, starts, false);
    }
    if stage.backing(values) == "shadow" {
        stage.shadow(text, 60.0);
    }
    if !follows {
        stage.fade_in(text, from, settle);
    }
    stage.show(text, from, to);
}

pub fn build(stage: &mut Stage, values: &Values, _: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let size = stage.px(TEXT) * size_factor(values);
    let style = stage.lettering(values, size);
    let area = [stage.safe.width - size * 0.5, size * LINE * LINES * 1.02];
    let cues = cues(values);
    let wanted = values.number("words").max(1.0) as usize;
    let parts = |most: usize| cues.iter().map(|cue| groups(cue.words.len(), most).len()).sum::<usize>();
    let most = (wanted..=MOST_WORDS.max(wanted)).find(|most| parts(*most) <= MOST_PARTS).ok_or(TOO_MANY)?;
    if most > wanted {
        stage.notes.push(format!("Für so viel Text stehen {most} Wörter gleichzeitig da, sonst werden es zu viele Ebenen."));
    }
    let mut end: f64 = 0.0;
    let mut shown_until = f64::NEG_INFINITY;
    let mut number = 0;
    let frame = stage.rate.frame_duration().seconds();
    for cue in &cues {
        let mut times = on_frames(&cue.times, stage.rate);
        if times.first().is_some_and(|first| *first < end) {
            let shift = end - times.first().copied().unwrap_or(0.0);
            times.iter_mut().for_each(|time| *time += shift);
        }
        for range in groups(cue.words.len(), most) {
            let Some(words) = cue.words.get(range.clone()) else { continue };
            let text = words.join(" ");
            let single = pages(&style, &text, [area[0], size * LINE * 1.02], [size * ONE_LINE, size]);
            let shown = if single.len() == 1 { single } else { pages(&style, &text, area, [size * SMALLEST, size]) };
            for page in shown {
                let first = range.start + page.first;
                number += 1;
                if number > MOST_PARTS {
                    return Err(TOO_MANY.into());
                }
                let own = times.get(first..=first + page.words.len()).unwrap_or_default().to_vec();
                let follows = own.first().is_some_and(|first| first - shown_until <= frame * 1.5);
                show(stage, values, &style, &page, &own, (&format!("Untertitel-Teil {number}"), follows));
                shown_until = own.last().copied().unwrap_or(shown_until);
            }
        }
        end = times.last().copied().unwrap_or(end);
    }
    if number == 0 {
        return Err("Die Untertitel haben keine gültigen Zeiten: „Bis“ muss nach „Von“ liegen.".into());
    }
    Ok(end)
}
