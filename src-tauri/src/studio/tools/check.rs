use super::check_edges;
use super::check_text::{self, Block, Bounds, Covered};
use super::cuts::{Scenery, cut_times, is_clip};
use super::input::{comp, footage, seconds};
use crate::ai::agent::ToolOutput;
use crate::reference::command::CancelOnDrop;
use crate::reference::composition::Composition;
use crate::reference::film::Film;
use crate::studio::host::StudioHost;
use crate::studio::space::hidden_texts;
use l8engine_engine::project::ItemId;
use l8engine_engine::raster::Image;
use l8engine_engine::time::Tick;
use serde_json::{Value, json};
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

const FRAME_SIDE: u32 = 160;
const CONTRAST_SIDE: u32 = 640;
const SAMPLES_PER_SECOND: f64 = 10.0;
const MAX_SAMPLES: f64 = 400.0;
const MAX_CONTRAST: usize = 24;
const MOST_LOOKS: usize = 12;
const HIDDEN: f64 = 0.15;
const MAX_FINDINGS: usize = 30;
const DARK: f32 = 0.03;
const FLAT: f32 = 0.015;
const STILL: f32 = 0.0009;
const LONGEST_STILL: f64 = 4.0;
const SHORTEST_BLANK: f64 = 0.1;
const HOOK: f64 = 2.0;
const CALM: f32 = 0.0022;
const MOST_CALM: f64 = 0.4;
const NEW_SHOT: f32 = 0.1;
const LONGEST_SHOT: f64 = 3.2;
const LISTED: usize = 6;
const LEAST_CONTRAST: f64 = 3.0;
const LOUDEST_PEAK: f64 = -1.0;
const PEAK_SLACK: f64 = 0.3;
const TARGET: f64 = -14.0;
const LOUDNESS_SLACK: f64 = 1.0;
const FULL_PEAK: f64 = -1.6;
const INTERRUPTED: &str = "Die Prüfung wurde unterbrochen.";
const LUMINANCE: [f32; 3] = [0.2126, 0.7152, 0.0722];

struct Captured {
    film: Composition,
    blocks: Vec<Block>,
    cuts: Vec<f64>,
    missing: Vec<String>,
    scenery: Scenery,
    comp: ItemId,
    empty: bool,
    drawn: bool,
}

struct Look {
    at: f64,
    dark: bool,
    flat: bool,
    still: bool,
    calm: bool,
}

fn runs(looks: &[Look], end: f64, test: impl Fn(&Look) -> bool) -> Vec<(f64, f64)> {
    let mut found: Vec<(f64, f64)> = Vec::new();
    let mut open = None;
    for look in looks {
        match (test(look), open) {
            (true, None) => open = Some(look.at),
            (false, Some(from)) => {
                found.push((from, look.at));
                open = None;
            }
            _ => {}
        }
    }
    found.extend(open.map(|from| (from, end)));
    found
}

fn looks(times: &[f64], frames: &[Arc<Image>]) -> Vec<Look> {
    let mut before: Option<&Arc<Image>> = None;
    let mut out = Vec::with_capacity(times.len());
    for (at, frame) in times.iter().zip(frames) {
        let (mut low, mut high) = ([f32::MAX; 3], [f32::MIN; 3]);
        for pixel in &frame.data {
            let pixel = crate::reference::palette::opaque(*pixel);
            for channel in 0..3 {
                low[channel] = low[channel].min(pixel[channel]);
                high[channel] = high[channel].max(pixel[channel]);
            }
        }
        let change = before.map(|before| change(before, frame));
        let below = |limit: f32| change.is_some_and(|change| change < limit);
        let flat = (0..3).all(|channel| high[channel] - low[channel] < FLAT);
        out.push(Look { at: *at, dark: high.iter().all(|value| *value < DARK), flat, still: below(STILL), calm: below(CALM) });
        before = Some(frame);
    }
    out
}

fn change(before: &Image, after: &Image) -> f32 {
    let total: f32 = before.data.iter().zip(&after.data).map(|(a, b)| (0..3).map(|channel| (a[channel] - b[channel]).abs()).fold(0.0, f32::max)).sum();
    total / (after.data.len().max(1) as f32)
}

fn shots(times: &[f64], frames: &[Arc<Image>], end: f64) -> Vec<(f64, f64)> {
    let mut found = Vec::new();
    let Some(mut first) = times.first().copied().zip(frames.first()) else { return found };
    for (at, frame) in times.iter().zip(frames) {
        if change(first.1, frame) > NEW_SHOT {
            found.push((first.0, *at));
            first = (*at, frame);
        }
    }
    found.push((first.0, end));
    found
}

fn motion_findings(looks: &[Look], shots: &[(f64, f64)]) -> Vec<String> {
    let mut out = Vec::new();
    let calm = looks.iter().skip(1).filter(|look| look.calm).count() as f64 / (looks.len().max(2) - 1) as f64;
    if calm > MOST_CALM {
        out.push(format!("HINWEIS: In {:.0} % der Zeit bewegt sich fast nichts. Kamerafahrt über die Szene, bewegte Teile in den Zeichnungen, versetzte Auftritte.", calm * 100.0));
    }
    let long: Vec<String> = shots.iter().filter(|(from, to)| to - from > LONGEST_SHOT).take(LISTED).map(|(from, to)| format!("{}–{} s", seconds(*from), seconds(*to))).collect();
    if !long.is_empty() {
        out.push(format!("HINWEIS {}: lange dasselbe Bild. Neue Einstellung, Ausschnitt oder Fahrt, außer am ruhigen Schluss.", long.join(", ")));
    }
    out
}

fn sample_times(film: &Composition, cuts: &[f64]) -> Vec<f64> {
    let (length, frame) = (film.duration(), 1.0 / film.frame_rate().max(1.0));
    let step = (1.0 / SAMPLES_PER_SECOND).max(length / MAX_SAMPLES).max(frame);
    let last = (length - frame).max(0.0);
    let mut times: Vec<f64> = (0..=(last / step) as usize).map(|index| index as f64 * step).chain([last]).collect();
    if (cuts.len() as f64) < MAX_SAMPLES {
        times.extend(cuts.iter().flat_map(|cut| [cut - frame, *cut]).map(|time| time.clamp(0.0, last)));
    }
    times.sort_by(f64::total_cmp);
    times.dedup_by(|a, b| (*a - *b).abs() < frame / 2.0);
    times
}

fn picture_findings(film: &Composition, looks: &[Look]) -> Vec<String> {
    let end = film.duration();
    let mut out = Vec::new();
    let span = |(from, to): (f64, f64)| format!("{}–{} s", seconds(from), seconds(to));
    let long = |(from, to): &(f64, f64)| to - from >= SHORTEST_BLANK;
    if looks.first().is_some_and(|look| look.flat || look.dark) {
        out.push("FEHLER 0 s: Das erste Bild ist leer. Es ist auch das Vorschaubild, also von Anfang an etwas zeigen.".to_string());
    }
    out.extend(runs(looks, end, |look| look.dark).into_iter().filter(long).map(|run| format!("FEHLER {}: schwarzes Bild.", span(run))));
    out.extend(runs(looks, end, |look| look.flat && !look.dark).into_iter().filter(long).map(|run| format!("FEHLER {}: nur Hintergrund, kein Inhalt.", span(run))));
    let still = |(from, to): &(f64, f64)| to - from >= LONGEST_STILL;
    out.extend(runs(looks, end, |look| look.still && !look.flat).into_iter().filter(still).map(|run| format!("HINWEIS {}: Bild steht still. Langsamer Zoom, neue Einstellung oder kürzer.", span(run))));
    let early = looks.iter().filter(|look| look.at > 0.0 && look.at <= HOOK.min(end));
    if end > HOOK && early.clone().count() > 0 && early.clone().all(|look| look.still) {
        out.push("HINWEIS 0–2 s: In den ersten zwei Sekunden bewegt sich nichts.".to_string());
    }
    out
}

fn contrast(frame: &Image, bounds: Bounds, scale: f64) -> Option<f64> {
    let (width, height) = (frame.width as usize, frame.height as usize);
    let edge = |value: f64, most: usize| (value * scale).round().clamp(0.0, most as f64) as usize;
    let [left, top, right, bottom] = [edge(bounds[0], width), edge(bounds[1], height), edge(bounds[2], width), edge(bounds[3], height)];
    let linear = |value: f32| if value <= 0.040_45 { value / 12.92 } else { ((value + 0.055) / 1.055).powf(2.4) };
    let light = |pixel: [f32; 4]| {
        let pixel = crate::reference::palette::opaque(pixel);
        (0..3).map(|channel| linear(pixel[channel].clamp(0.0, 1.0)) * LUMINANCE[channel]).sum::<f32>()
    };
    let mut lights: Vec<f32> = (top..bottom).flat_map(|row| frame.data[row * width + left..row * width + right].iter().map(|pixel| light(*pixel))).collect();
    if lights.len() < 20 {
        return None;
    }
    lights.sort_by(f32::total_cmp);
    let at = |share: f64| f64::from(lights[((lights.len() - 1) as f64 * share) as usize]);
    Some((at(0.97) + 0.05) / (at(0.03) + 0.05))
}

fn contrast_findings(film: &Composition, blocks: &[Block], cancel: &Arc<AtomicBool>) -> Result<Vec<String>, String> {
    let chosen: Vec<&Block> = blocks.iter().filter(|block| !block.made && block.covered.is_none()).take(MAX_CONTRAST).collect();
    let times: Vec<f64> = chosen.iter().map(|block| block.middle().at).collect();
    let frames = film.frames(&times, CONTRAST_SIDE, cancel).into_iter().collect::<Result<Vec<_>, _>>()?;
    let found = chosen.iter().zip(&frames).filter_map(|(block, frame)| {
        let value = contrast(frame, block.middle().bounds, f64::from(frame.width) / f64::from(film.size().0.max(1)))?;
        (value < LEAST_CONTRAST).then(|| format!("FEHLER {} s {}: Kontrast nur {:.1}:1, nötig sind 4,5:1. Farbe ändern oder Fläche dahinter.", seconds(block.middle().at), block.name(), value))
    });
    Ok(found.collect())
}

fn mark_covered(captured: &mut Captured, cancel: &Arc<AtomicBool>) -> Result<(), String> {
    let Captured { blocks, scenery, comp, .. } = captured;
    let mut looked: Vec<(f64, Vec<(Vec<u64>, Covered)>)> = Vec::new();
    let mut at_time = |time: f64, block: &Block| -> Result<Option<Covered>, String> {
        let known = looked.iter().position(|(known, _)| (known - time).abs() < 1.0 / SAMPLES_PER_SECOND);
        if known.is_none() && looked.len() >= MOST_LOOKS {
            return Ok(None);
        }
        let place = match known {
            Some(place) => place,
            None => {
                let hidden = hidden_texts(scenery, *comp, Tick::from_seconds_f64(time), cancel)?;
                looked.push((time, hidden.into_iter().filter(|hidden| hidden.share >= HIDDEN).map(|hidden| (hidden.chain, Covered { share: hidden.share, by: hidden.by })).collect()));
                looked.len() - 1
            }
        };
        let same = |chain: &[u64]| chain.last() == Some(&block.layer) && chain.first() == Some(&block.within.unwrap_or(block.layer));
        Ok(looked[place].1.iter().find(|(chain, _)| same(chain)).map(|(_, covered)| *covered))
    };
    for block in blocks.iter_mut().filter(|block| !block.made) {
        let Some(covered) = at_time(block.middle().at, block)? else { continue };
        let later = block.samples[block.samples.len() * 3 / 4].at;
        block.covered = at_time(later, block)?.map(|_| covered);
    }
    Ok(())
}

pub fn sound_findings(measured: &Result<Value, String>) -> (String, Vec<String>) {
    let Ok(measured) = measured else { return ("kein Ton".into(), vec!["HINWEIS: Das Video hat keinen Ton.".into()]) };
    let (Some(loudness), Some(peak)) = (measured["integrated"].as_f64(), measured["peak"].as_f64()) else {
        return ("kein Ton".into(), vec!["HINWEIS: Das Video hat keinen Ton.".into()]);
    };
    let mut out = Vec::new();
    if loudness < TARGET - LOUDNESS_SLACK && peak > FULL_PEAK {
        out.push(format!("FEHLER Ton: {loudness:.1} LUFS statt {TARGET:.0}, die Spitzen sind schon bei {peak:.1} dBFS. Die Ebene mit den lautesten Spitzen 2 bis 4 dB leiser stellen (audio/levels), dann audio.normalize mit target {TARGET:.0}."));
    } else if (loudness - TARGET).abs() > LOUDNESS_SLACK {
        out.push(format!("FEHLER Ton: {loudness:.1} LUFS statt {TARGET:.0}. audio.normalize mit target {TARGET:.0} behebt das."));
    }
    if peak > LOUDEST_PEAK + PEAK_SLACK {
        out.push(format!("FEHLER Ton: Spitze {peak:.1} dBFS, höchstens {LOUDEST_PEAK:.0}. Leiser stellen oder audio.normalize."));
    }
    (format!("{loudness:.1} LUFS, Spitze {peak:.1} dBFS"), out)
}

fn examine(mut captured: Captured, sound: &Result<Value, String>, cancel: &Arc<AtomicBool>) -> Result<String, String> {
    mark_covered(&mut captured, cancel)?;
    let film = &captured.film;
    let (width, height) = film.size();
    let head = format!("Geprüft: „{}“ (Komposition {}), {} s, {width}×{height}, {} B/s", film.name, captured.comp.0, seconds(film.duration()), seconds(film.frame_rate()));
    if captured.empty {
        return Ok(format!("{head}.\nFEHLER: Die Komposition ist leer."));
    }
    let times = sample_times(film, &captured.cuts);
    let frames = film.frames(&times, FRAME_SIDE, cancel).into_iter().collect::<Result<Vec<_>, _>>()?;
    let (loudness, sound) = sound_findings(sound);
    let mut findings: Vec<String> = captured.missing.iter().map(|name| format!("FEHLER: „{name}“ fehlt auf dem Datenträger. Nur der Nutzer kann es neu verknüpfen.")).collect();
    let looks = looks(&times, &frames);
    findings.extend(picture_findings(film, &looks));
    if captured.drawn && film.duration() > HOOK {
        findings.extend(motion_findings(&looks, &shots(&times, &frames, film.duration())));
    }
    findings.extend(check_edges::findings(&captured.scenery, captured.comp));
    findings.extend(check_text::findings(&captured.blocks, f64::from(width), f64::from(height)));
    findings.extend(contrast_findings(film, &captured.blocks, cancel)?);
    findings.extend(sound);
    findings.sort_by_key(|line| !line.starts_with("FEHLER"));
    let total = findings.len();
    findings.truncate(MAX_FINDINGS);
    if total > MAX_FINDINGS {
        findings.push(format!("… und {} weitere.", total - MAX_FINDINGS));
    }
    if findings.is_empty() {
        findings.push("Nichts gefunden. Sieh dir das Ergebnis noch mit look an.".into());
    }
    Ok(format!("{head}, {loudness}.\n{}", findings.join("\n")))
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let wanted = input.clone();
    let (captured, loudness) = host.read(move |session| {
        let (id, comp) = comp(session, &wanted)?;
        let mut missing: Vec<String> = comp.layers.iter().filter_map(|layer| session.project.item(layer.source.item()?)).filter(|item| footage(item).is_some_and(|footage| footage.missing)).map(|item| item.name.clone()).collect();
        missing.sort();
        missing.dedup();
        let captured = Captured {
            film: Composition::capture(session, Some(&json!(id.0)))?,
            blocks: check_text::blocks(session, id, comp),
            cuts: cut_times(&session.project, comp),
            missing,
            scenery: Scenery::of(session),
            comp: id,
            empty: comp.layers.iter().next().is_none(),
            drawn: !comp.layers.iter().any(|layer| is_clip(&session.project, layer)),
        };
        Ok((captured, session.loudness_job(id)))
    })
    .await?;
    let cancel = Arc::new(AtomicBool::new(false));
    let _guard = CancelOnDrop(cancel.clone());
    let report = tauri::async_runtime::spawn_blocking(move || examine(captured, &loudness().map_err(|error| error.to_string()), &cancel)).await.map_err(|_| INTERRUPTED.to_string())?;
    report.map(ToolOutput::from)
}

#[cfg(test)]
#[path = "check_tests.rs"]
mod tests;
