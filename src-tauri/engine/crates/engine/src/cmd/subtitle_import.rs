//! Bounded plain SRT import. Parsing and the complete frame-rounded plan precede
//! any edit; existing layer commands run in the established atomic undo batch.
use l8engine_project::ItemId;
use l8engine_time::Tick;
use serde::Deserialize;
use serde_json::{Value, json};

use super::text_anim::cue::{CueAnimation, reveal_end};
use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};

const MAX_BYTES: usize = 256_000;
const MAX_CUES: usize = 200;

fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad("text.srtPreview", message)
}

fn timestamp(text: &str) -> Result<u64> {
    let b = text.as_bytes();
    if b.len() != 12 || b[2] != b':' || b[5] != b':' || b[8] != b',' || !b.iter().enumerate().all(|(i, byte)| matches!(i, 2 | 5 | 8) || byte.is_ascii_digit()) {
        return Err(invalid("SRT-Zeit benötigt HH:MM:SS,mmm ohne Zusatzangaben."));
    }
    let number = |range: std::ops::Range<usize>| text[range].parse::<u64>().unwrap_or(0);
    let (hours, minutes, seconds, millis) = (number(0..2), number(3..5), number(6..8), number(9..12));
    if minutes > 59 || seconds > 59 {
        return Err(invalid("SRT-Minuten und -Sekunden müssen zwischen 00 und 59 liegen."));
    }
    Ok(((hours * 60 + minutes) * 60 + seconds) * 1000 + millis)
}

fn plan(s: &Session, comp: u64, text: &str, animation: CueAnimation) -> Result<Value> {
    if s.state.active_comp != Some(ItemId(comp)) || s.state.text_edit.is_some() {
        return Err(invalid("Aktive Zielkomposition wählen und Textbearbeitung beenden."));
    }
    let target = s.project.comp(ItemId(comp)).ok_or_else(|| invalid("Zielkomposition existiert nicht mehr."))?;
    if target.width == 0 || target.height == 0 || target.duration <= Tick::ZERO || !target.frame_rate.as_f64().is_finite() || target.frame_rate.as_f64() <= 0.0
    {
        return Err(invalid("Zielkomposition benötigt ein gültiges Format, eine positive Dauer und Bildrate."));
    }
    if text.len() > MAX_BYTES || text.trim().is_empty() || text.chars().any(|c| c.is_control() && !matches!(c, '\n' | '\r' | '\t')) {
        return Err(invalid("Leere, beschädigte oder zu große SRT-Eingabe (maximal 256 kB)."));
    }
    let normalized = text.strip_prefix('\u{feff}').unwrap_or(text).replace("\r\n", "\n").replace('\r', "\n");
    let lines: Vec<_> = normalized.lines().collect();
    let mut cues = Vec::new();
    let (mut previous_number, mut previous_end, mut previous_tick) = (0, 0, Tick::ZERO);
    for block in lines.split(|line| line.trim().is_empty()).filter(|block| !block.is_empty()) {
        if cues.len() >= MAX_CUES || block.len() < 3 {
            return Err(invalid("SRT benötigt Nummer, Zeitintervall und Text je Eintrag; maximal 200 Einträge."));
        }
        if !block[0].bytes().all(|byte| byte.is_ascii_digit()) {
            return Err(invalid("SRT-Nummern benötigen ausschließlich Ziffern."));
        }
        let number = block[0].parse::<u32>().map_err(|_| invalid("SRT-Einträge benötigen positive, aufsteigende Nummern."))?;
        if number <= previous_number {
            return Err(invalid("SRT-Nummern müssen positiv und streng aufsteigend sein."));
        }
        let (start, end) = block[1].split_once(" --> ").ok_or_else(|| invalid("Ungültiges SRT-Zeitintervall."))?;
        let (start_ms, end_ms) = (timestamp(start)?, timestamp(end)?);
        let start = Tick::from_seconds_f64(start_ms as f64 / 1000.0);
        let end = Tick::from_seconds_f64(end_ms as f64 / 1000.0);
        let (rounded_start, rounded_end) = (target.frame_rate.snap_nearest(start), target.frame_rate.snap_nearest(end));
        if start_ms >= end_ms
            || start_ms < previous_end
            || end > target.duration
            || rounded_end > target.duration
            || rounded_start < previous_tick
            || rounded_end <= rounded_start
        {
            return Err(invalid(
                "Intervalle müssen aufsteigend, überlappungsfrei und innerhalb der Komposition liegen; nach Bildrundung mindestens ein Frame. Kein automatisches Kürzen.",
            ));
        }
        let body = block[2..].join("\n");
        if body.trim().is_empty() || body.len() > 4000 {
            return Err(invalid("Jeder Untertitel benötigt 1–4000 Byte Text."));
        }
        cues.push(json!({"number":number,"sourceStart":start_ms as f64 / 1000.0,"sourceEnd":end_ms as f64 / 1000.0,
            "start":rounded_start.seconds(),"end":rounded_end.seconds(),"text":body}));
        if animation.preset().is_some() {
            let end = reveal_end(target.frame_rate, rounded_start, rounded_end)?;
            if let Some(cue) = cues.last_mut() {
                cue["animationEnd"] = json!(end.seconds());
            }
        }
        previous_number = number;
        previous_end = end_ms;
        previous_tick = rounded_end;
    }
    if cues.is_empty() {
        return Err(invalid("Keine SRT-Einträge gefunden."));
    }
    // One predictable editable text box; no safe-area or font-availability claim.
    let (width, height) = (f64::from(target.width), f64::from(target.height));
    // layer.newText clamps paragraph dimensions to one pixel. Preview those exact
    // dimensions and keep the resulting box inside even a one-pixel composition.
    let (box_width, box_height) = ((width * 0.8).max(1.0), (height * 0.2).max(1.0));
    let (left, top) = ((width - box_width) / 2.0, (height * 0.7).min(height - box_height));
    let mut result = json!({"comp":comp,"revision":s.revision,"format":"srt","timeBase":"compSeconds",
        "selectedLayers":s.state.selected_layers.iter().map(|id|id.0).collect::<Vec<_>>(),
        "frameRate":target.frame_rate.num as f64 / target.frame_rate.den as f64,"duration":target.duration.seconds(),
        "box":[left,top,box_width,box_height],"fontSize":(height*0.05).clamp(1.0,72.0),"cues":cues});
    if let Some(preset) = animation.preset() {
        result["animation"] = json!(preset);
    }
    Ok(result)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PreviewRequest {
    comp: u64,
    text: String,
    #[serde(default)]
    animation: CueAnimation,
}

fn preview(s: &mut Session, p: &Value) -> Result<Value> {
    let request: PreviewRequest = serde_json::from_value(p.clone()).map_err(|_| invalid("Komposition und SRT-Text ausdrücklich angeben."))?;
    plan(s, request.comp, &request.text, request.animation)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ImportRequest {
    comp: u64,
    text: String,
    #[serde(default)]
    animation: CueAnimation,
    expected_preview: Value,
    confirm_import: bool,
}

fn steps(comp: u64, checked: &Value) -> Vec<Value> {
    let mut steps = Vec::new();
    for cue in checked["cues"].as_array().into_iter().flatten() {
        steps.push(json!({"command":"layer.newText","literalParams":true,"params":{
            "comp":comp,"index":1,"text":cue["text"],"name":format!("Untertitel {}", cue["number"]),
            "box":checked["box"],"size":checked["fontSize"],"justify":"center","edit":false}}));
        let reference = format!("${}.layer", steps.len());
        steps.push(json!({"command":"layer.timing","params":{"comp":comp,"layers":[reference.clone()],
            "start":cue["start"],"in":cue["start"],"out":cue["end"]}}));
        if let Some(preset) = checked.get("animation") {
            steps.push(json!({"command":"layer.applyTextPreset","params":{"comp":comp,"layer":reference,"preset":preset,"fitToCue":true}}));
        }
    }
    steps
}

fn import(s: &mut Session, p: &Value) -> Result<Value> {
    let request: ImportRequest =
        serde_json::from_value(p.clone()).map_err(|_| invalid("Vollständige SRT-Vorschau und ausdrückliche Bestätigung erforderlich."))?;
    let checked = plan(s, request.comp, &request.text, request.animation)?;
    if !request.confirm_import || !super::wire::equivalent(&checked, &request.expected_preview) {
        return Err(invalid("Vorschau ist veraltet oder nicht bestätigt. Eingabe und Ziel erneut prüfen."));
    }
    let commands = steps(request.comp, &checked);
    s.execute_checked("engine.batch", json!({"label":"Import SRT Subtitles","atomic":true,"steps":commands}))?;
    Ok(json!({"comp":request.comp,"imported":checked["cues"].as_array().map_or(0, Vec::len)}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "text.srtPreview",
            "Preview SRT Subtitles",
            "{comp,text,animation?: none|typewriter|fadeUpCharacters} → validated plain SRT cues, frame-rounded composition seconds and native revision",
            preview
        ),
        cmd!(
            "text.importSrt",
            "Import SRT Subtitles",
            [],
            None,
            "{comp,text,animation?: none|typewriter|fadeUpCharacters,expectedPreview,confirmImport:true}",
            super::always,
            import
        ),
    ]
}

#[cfg(test)]
mod animation_tests;
#[cfg(test)]
mod tests;
