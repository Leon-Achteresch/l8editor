use super::analysis::Analysis;
use super::events::{Direction, Easing, Effect, Event, quantile};
use super::key_images::KeyImages;
use super::music;
use super::measures::Measures;
use super::sample::{GRID, Sample};
use super::{shots, suggestions};
use std::collections::BTreeMap;

const CURVE_CHARS: usize = 60;
const MAX_LISTED_TIMES: usize = 24;
const TOP_SHARES: usize = 3;
const MAX_FRAME_RATE: f64 = 240.0;
const DRIFT_ACTIVITY: f32 = 0.002;
const DRIFT_SHARE: f32 = 0.4;
const RESTLESS_GROUND: usize = 12;
const MOSTLY_MOVING: f64 = 0.6;

pub fn text(analysis: &Analysis) -> String {
    let mut lines = vec![format_line(analysis)];
    if analysis.still {
        lines.push("Bewegung: keine, die Vorlage ist ein Standbild.".into());
    } else {
        lines.push(cut_line(analysis));
        lines.extend(motion_lines(analysis));
    }
    lines.push(color_line(analysis));
    lines.push(surface_line(analysis));
    lines.push(layout_line(analysis));
    if !analysis.still {
        lines.push(sound_line(analysis));
    }
    lines.join("\n")
}

pub fn number(value: f64, digits: usize) -> String {
    format!("{value:.digits$}").replace('.', ",")
}

pub fn seconds(value: f64) -> String {
    format!("{} s", number(value, if value < 10.0 { 2 } else { 1 }))
}

fn counted(count: usize, one: &str, many: &str) -> String {
    format!("{count} {}", if count == 1 { one } else { many })
}

pub fn percent(share: f32) -> String {
    format!("{} %", (share * 100.0).round())
}

fn times(values: impl Iterator<Item = f64>) -> String {
    let values: Vec<f64> = values.collect();
    let listed: Vec<String> = values.iter().take(MAX_LISTED_TIMES).map(|value| number(*value, 1)).collect();
    let rest = values.len().saturating_sub(MAX_LISTED_TIMES);
    if rest == 0 { listed.join(" · ") } else { format!("{} · und {rest} weitere", listed.join(" · ")) }
}

fn median(values: impl Iterator<Item = f64>) -> f64 {
    let mut values: Vec<f64> = values.collect();
    values.sort_by(f64::total_cmp);
    values.get(values.len() / 2).copied().unwrap_or(0.0)
}

fn mean(samples: &[Sample], value: impl Fn(&Sample) -> f32) -> f32 {
    samples.iter().map(value).sum::<f32>() / samples.len().max(1) as f32
}

fn format_line(analysis: &Analysis) -> String {
    let (width, height) = analysis.size;
    let shape = match f64::from(width) / f64::from(height.max(1)) {
        ratio if ratio > 1.1 => "quer",
        ratio if ratio < 0.9 => "hochkant",
        _ => "quadratisch",
    };
    if analysis.still {
        return format!("Format: {width}×{height} {shape}, Standbild");
    }
    let rate = match analysis.frame_rate {
        rate if rate > MAX_FRAME_RATE => "Bildrate nicht angegeben".into(),
        rate => format!("{} Bilder/s", number(rate, if rate.fract() < 0.01 { 0 } else { 2 })),
    };
    format!(
        "Format: {width}×{height} {shape}, {rate}, ausgewertet {}–{} von {}",
        number(analysis.range.start, 1),
        seconds(analysis.range.end),
        seconds(analysis.duration)
    )
}

fn cut_line(analysis: &Analysis) -> String {
    if analysis.cuts.is_empty() {
        return "Schnitt: keine harten Schnitte, alles läuft in einer Einstellung ineinander".into();
    }
    let edges: Vec<f64> = std::iter::once(analysis.range.start).chain(analysis.cuts.iter().copied()).chain([analysis.range.end]).collect();
    let shots: Vec<f64> = edges.windows(2).map(|pair| pair[1] - pair[0]).collect();
    let average = shots.iter().sum::<f64>() / shots.len() as f64;
    let spread = (shots.iter().map(|shot| (shot - average).powi(2)).sum::<f64>() / shots.len() as f64).sqrt() / average;
    let rhythm = if spread < 0.25 { "gleichmäßig" } else { "wechselnd" };
    let (short, long) = shots.iter().fold((f64::MAX, 0.0f64), |(low, high), shot| (low.min(*shot), high.max(*shot)));
    format!(
        "Schnitt: {} bei {}; Einstellungen im Mittel {} ({}–{}), Rhythmus {rhythm}",
        counted(analysis.cuts.len(), "harter Schnitt", "harte Schnitte"),
        times(analysis.cuts.iter().copied()),
        seconds(average),
        number(short, 2),
        seconds(long)
    )
}

fn motion_lines(analysis: &Analysis) -> Vec<String> {
    let measures = Measures::of(analysis);
    let force = match quantile(&analysis.activity, 0.9) {
        level if level < 0.03 => "sehr ruhig",
        level if level < 0.15 => "sanft",
        level if level < 0.6 => "lebhaft",
        _ => "sehr kräftig",
    };
    let short: Vec<&Event> = analysis.events.iter().filter(|event| !event.is_long()).collect();
    let drifting = analysis.activity.iter().filter(|activity| (DRIFT_ACTIVITY..analysis.limit).contains(*activity)).count() as f32 / analysis.activity.len().max(1) as f32;
    let drift = if drifting < DRIFT_SHARE { String::new() } else { format!("; dazu verändert sich das Bild {} der Zeit langsam und fließend", percent(drifting)) };
    if analysis.events.is_empty() {
        return vec![format!("Bewegung: {force}, keine abgegrenzten Phasen{drift}")];
    }
    let mut lines = vec![
        format!(
            "Zielwerte: {} Phasen je Sekunde, {}, {} der Zeit in Bewegung, {}",
            number(measures.per_second, 2),
            if measures.has_short_phases() { format!("typisch {} lang", seconds(measures.typical)) } else { "alle lang und durchgehend".into() },
            percent(measures.moving as f32),
            measures.shot.map_or("kein harter Schnitt".into(), |shot| format!("alle {} ein harter Schnitt", seconds(shot)))
        ),
        format!("Phasen (Anfang+Dauer in s): {}", phases(analysis, |_| None)),
        format!("Passende Bewegungen (motion.apply): {}", preset_text(analysis, &measures)),
        format!("Bewegung: {force}{drift}"),
    ];
    if !short.is_empty() {
        let staggered: Vec<f64> = short.iter().filter(|event| event.pulses > 1).map(|event| event.seconds() / event.pulses as f64).collect();
        if staggered.len() * 3 >= short.len() {
            lines.push(format!("Staffelung: {} von {} Phasen haben mehrere Teile nacheinander, Versatz etwa {}", staggered.len(), short.len(), seconds(median(staggered.into_iter()))));
        }
    }
    lines.push(format!("Beschleunigung (geschätzt): {}", shares(&analysis.events, |event| event.easing, easing_name)));
    lines.push(format!("Richtung: {}", shares(&analysis.events, |event| event.direction, direction_name)));
    lines.push(format!("Wirkung: {}", shares(&analysis.events, |event| event.effect, effect_name)));
    let rebounds = short.iter().filter(|event| event.rebounds).count();
    if rebounds * 4 >= short.len().max(1) {
        lines.push(format!("Nachfedern: bei {rebounds} von {} Phasen", short.len()));
    }
    lines.push(curve_line(analysis));
    lines
}

pub fn phases(analysis: &Analysis, label: impl Fn(&Event) -> Option<&'static str>) -> String {
    let written = |event: &Event| {
        let span = format!("{}+{}", number(event.start, 1), number(event.seconds(), 1));
        label(event).map_or(span.clone(), |label| format!("{span} {label}"))
    };
    let listed: Vec<String> = analysis.events.iter().take(MAX_LISTED_TIMES).map(written).collect();
    let rest = analysis.events.len().saturating_sub(MAX_LISTED_TIMES);
    if rest == 0 { listed.join(" · ") } else { format!("{} · und {rest} weitere", listed.join(" · ")) }
}

fn preset_text(analysis: &Analysis, measures: &Measures) -> String {
    let presets = suggestions::presets(&analysis.events, measures.moving > MOSTLY_MOVING).join(", ");
    match measures.easings.first() {
        Some(easing) => format!("{presets}; {}", suggestions::manner(*easing, measures.typical)),
        None => presets,
    }
}

fn shares<K: Ord + Copy>(events: &[Event], key: impl Fn(&Event) -> K, name: impl Fn(K) -> &'static str) -> String {
    let mut weights: BTreeMap<K, usize> = BTreeMap::new();
    for event in events {
        *weights.entry(key(event)).or_default() += 1;
    }
    let mut ranked: Vec<(K, usize)> = weights.into_iter().collect();
    ranked.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    let share = |count: usize| percent(count as f32 / events.len() as f32);
    ranked.iter().take(TOP_SHARES).map(|(kind, count)| format!("{} {}", name(*kind), share(*count))).collect::<Vec<_>>().join(", ")
}

pub fn easing_value(easing: Easing) -> &'static str {
    match easing {
        Easing::Out => "easyEaseIn",
        Easing::In => "easyEaseOut",
        Easing::InOut => "easyEase",
        Easing::Linear => "linear",
    }
}

pub fn easing_name(easing: Easing) -> &'static str {
    match easing {
        Easing::Out => "schnell los und weich abgebremst (easyEaseIn)",
        Easing::In => "weich los und abrupt zu Ende (easyEaseOut)",
        Easing::InOut => "weich los und weich abgebremst (easyEase)",
        Easing::Linear => "gleichförmig (linear)",
    }
}

fn direction_name(direction: Direction) -> &'static str {
    match direction {
        Direction::Left => "nach links",
        Direction::Right => "nach rechts",
        Direction::Up => "nach oben",
        Direction::Down => "nach unten",
        Direction::ZoomIn => "von der Mitte nach außen (größer werdend)",
        Direction::ZoomOut => "zur Mitte hin (kleiner werdend)",
        Direction::Spin => "drehend",
        Direction::Local => "an Ort und Stelle oder gemischt",
    }
}

fn effect_name(effect: Effect) -> &'static str {
    match effect {
        Effect::Builds => "baut Inhalt auf",
        Effect::Clears => "räumt Inhalt ab",
        Effect::Transforms => "wandelt Vorhandenes um",
    }
}

fn curve_line(analysis: &Analysis) -> String {
    let chunk = analysis.activity.len().div_ceil(CURVE_CHARS).max(1);
    let high = quantile(&analysis.activity, 0.98).max(f32::EPSILON);
    let digits: String = analysis
        .activity
        .chunks(chunk)
        .map(|part| {
            let level = part.iter().copied().fold(0.0, f32::max) / high;
            char::from_digit((level * 9.0).round().min(9.0) as u32, 10).unwrap_or('0')
        })
        .collect();
    format!("Bewegungsverlauf (je Ziffer {}, 0 ruhig bis 9 stark): {digits}", seconds(chunk as f64 / analysis.rate))
}

fn color_line(analysis: &Analysis) -> String {
    let swatches: Vec<String> = analysis.swatches.iter().map(|swatch| format!("{} {}", swatch.hex, percent(swatch.share))).collect();
    let light = match mean(&analysis.samples, |sample| sample.brightness) {
        level if level < 0.25 => "dunkel",
        level if level < 0.6 => "mittelhell",
        _ => "hell",
    };
    let contrast = match mean(&analysis.samples, |sample| sample.contrast) {
        level if level < 0.12 => "wenig Kontrast",
        level if level < 0.25 => "mittlerer Kontrast",
        _ => "hoher Kontrast",
    };
    let saturation = match mean(&analysis.samples, |sample| sample.saturation) {
        level if level < 0.06 => "fast unbunt",
        level if level < 0.3 => "gedämpfte Farben",
        _ => "kräftige Farben",
    };
    format!("Farben (Anteil an der Fläche): {}; {light}, {contrast}, {saturation}", swatches.join(", "))
}

fn surface_line(analysis: &Analysis) -> String {
    let (shading, detail) = (mean(&analysis.samples, |sample| sample.shading), mean(&analysis.samples, |sample| sample.detail));
    let look = if analysis.tones <= 14 && shading < 0.15 {
        "flächig, klare Formen ohne Verläufe"
    } else if shading > 0.45 {
        "weiche Verläufe, Schatten oder räumlicher Look"
    } else if detail > 0.12 {
        "detailreich, Foto- oder Texturanteil"
    } else {
        "Flächen mit einzelnen Verläufen oder Texturen"
    };
    let text = mean(&analysis.samples, |sample| sample.text);
    let writing = if text < 0.01 { "kaum erkennbare Schrift".into() } else { format!("etwa {} der Fläche vermutlich Schrift", percent(text)) };
    format!("Oberfläche: {look}; {writing}")
}

fn layout_line(analysis: &Analysis) -> String {
    let content = mean(&analysis.samples, |sample| sample.content);
    let cell = |row: usize, column: usize| mean(&analysis.samples, |sample| sample.cells[row * GRID + column]);
    let row = |row: usize| (0..GRID).map(|column| cell(row, column)).sum::<f32>();
    let column = |column: usize| (0..GRID).map(|row| cell(row, column)).sum::<f32>();
    let vertical = place([row(0), row(1), row(2)], ["oben", "mittig", "unten"]);
    let horizontal = place([column(0), column(1), column(2)], ["links", "mittig", "rechts"]);
    let first = analysis.samples.first().map_or([0.0; 3], |sample| sample.background);
    let changes = analysis.samples.windows(2).filter(|pair| shots::ground_changes(&pair[0], &pair[1])).count();
    let ground = match changes {
        0 => format!("Grund bleibt {}", super::palette::hex(first)),
        1..=RESTLESS_GROUND => format!("Grundfarbe wechselt {changes}-mal"),
        _ => "Grund ändert sich ständig".into(),
    };
    format!("Aufteilung: Inhalt füllt im Mittel {}, Schwerpunkt senkrecht {vertical}, waagrecht {horizontal}; {ground}", percent(content))
}

fn place(shares: [f32; 3], names: [&'static str; 3]) -> &'static str {
    let highest = (0..3).max_by(|a, b| shares[*a].total_cmp(&shares[*b])).unwrap_or(1);
    if shares[highest] < 0.42 { "verteilt" } else { names[highest] }
}

fn sound_line(analysis: &Analysis) -> String {
    if analysis.silent {
        return "Ton: ohne Ton".into();
    }
    let Some(beat) = analysis.beat else { return "Ton: vorhanden, kein klarer Takt".into() };
    let starts: Vec<f64> = analysis.cuts.iter().copied().chain(analysis.events.iter().map(|event| event.peak)).map(|time| time - analysis.range.start).collect();
    let tempo = format!("Ton: Takt etwa {} BPM (ein Schlag alle {})", beat.bpm.round(), seconds(60.0 / f64::from(beat.bpm)));
    if starts.len() < 4 { tempo } else { format!("{tempo}, {} der Schnitte und Animationen liegen auf dem Schlag", percent(music::on_beat(beat, &starts))) }
}

pub fn caption(analysis: &Analysis, keys: &KeyImages) -> String {
    let count = keys.overview.len();
    if analysis.still || keys.times().len() < 2 {
        return "Der Kontaktbogen zeigt ein einzelnes Bild.".into();
    }
    let numbers = |first: usize, last: usize| if first == last { format!("Bild {first}") } else { format!("Bilder {first}–{last}") };
    let parts = [
        (!keys.overview.is_empty()).then(|| format!("{} bei {}", numbers(1, count), list(&keys.overview, 1))),
        (!keys.sequence.is_empty()).then(|| format!("eine typische Bewegung im Ablauf, {} bei {}", numbers(count + 1, count + keys.sequence.len()), list(&keys.sequence, 2))),
    ];
    format!("Kontaktbogen (zeilenweise von links oben): {}", parts.into_iter().flatten().collect::<Vec<_>>().join("; "))
}

fn list(values: &[f64], digits: usize) -> String {
    let values: Vec<String> = values.iter().map(|value| number(*value, digits)).collect();
    format!("{} s", values.join(" · "))
}

#[cfg(test)]
#[path = "profile_tests.rs"]
mod tests;
