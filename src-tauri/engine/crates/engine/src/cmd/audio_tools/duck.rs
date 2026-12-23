use l8engine_keyframe::{Keyframe, Value as KV};
use l8engine_project::LayerId;
use l8engine_render::audio::audible;
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::super::{bad, comp_id, f_p, layers_p, unlocked};
use super::activity::{levels, tick};
use crate::{EngineError, Result, Session};

const CMD: &str = "audio.duck";
const SHORTEST_WORD: f64 = 0.08;
const SHORTEST_RAMP: f64 = 0.001;

fn layers_of(s: &Session, p: &Value, key: &str) -> Result<Option<Vec<LayerId>>> {
    match p.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(list) => Ok(Some(layers_p(s, &json!({"comp": p.get("comp"), "layers": list}))?.1)),
    }
}

pub(super) fn envelope(speech: &[(f64, f64)], (from, to): (f64, f64), attack: f64, release: f64) -> Vec<(f64, bool)> {
    let mut out: Vec<(f64, bool)> = vec![];
    for (start, end) in speech.iter().filter(|(start, end)| *end > from && *start < to) {
        match out.last().copied() {
            Some((released, false)) if released >= start - attack => {
                out.truncate(out.len() - 2);
            }
            _ => {
                out.push(((start - attack).max(from), false));
                out.push((start.max(from), true));
            }
        }
        out.push((*end, true));
        out.push((end + release, false));
    }
    out
}

pub(super) fn duck(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let amount = f_p(p, "amount").unwrap_or(-12.0);
    let attack = f_p(p, "attack").unwrap_or(0.25);
    let release = f_p(p, "release").unwrap_or(0.6);
    if !(-60.0..0.0).contains(&amount) || !(0.0..=5.0).contains(&attack) || !(0.0..=5.0).contains(&release) {
        return Err(bad(CMD, "amount must be -60 to below 0 dB, attack and release 0 to 5 s"));
    }
    let (attack, release) = (attack.max(SHORTEST_RAMP), release.max(SHORTEST_RAMP));
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let sounding = |id: &LayerId| comp.layer(*id).is_some_and(|layer| audible(&s.project, layer));
    let music = match layers_of(s, p, "music")? {
        Some(ids) => ids,
        None => s.state.selected_layers.clone(),
    };
    let music: Vec<LayerId> = music.into_iter().filter(sounding).collect();
    if music.is_empty() {
        return Err(bad(CMD, "select the music clip first"));
    }
    let music = unlocked(s, cid, music, CMD)?;
    let speech: Vec<LayerId> = match layers_of(s, p, "speech")? {
        Some(ids) => ids.into_iter().filter(sounding).collect(),
        None => comp.layers.iter().map(|layer| layer.id).filter(sounding).collect(),
    };
    let speech: Vec<LayerId> = speech.into_iter().filter(|id| !music.contains(id)).collect();
    if speech.is_empty() {
        return Err(bad(CMD, "there is no other clip with speech"));
    }
    let heard = levels(s, cid, &speech, CMD)?;
    let spoken = heard.active(heard.threshold(), attack + release, SHORTEST_WORD);
    if spoken.is_empty() {
        return Err(bad(CMD, "no speech found"));
    }
    let replaced = s.edit("Lower Music Under Speech", None, |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        let mut replaced = 0;
        for layer in comp.layers.iter_mut_where(|layer| music.contains(&layer.id)) {
            let window = (layer.in_point.seconds(), layer.out_point.seconds());
            let times: Vec<(Tick, bool)> = envelope(&spoken, window, attack, release).into_iter().map(|(at, low)| (layer.layer_time(tick(at)), low)).collect();
            let Some(gain) = layer.props.sub_mut("audio").and_then(|audio| audio.get_mut("levels")) else { continue };
            let base = gain.keys.iter().map(|key| key.value.as_vec2()).reduce(|a, b| [a[0].max(b[0]), a[1].max(b[1])]).unwrap_or_else(|| gain.value.as_vec2());
            replaced += gain.keys.len();
            gain.value = KV::Vec2(base);
            gain.keys.clear();
            for (at, low) in times {
                let by = if low { amount } else { 0.0 };
                l8engine_keyframe::set_key(&mut gain.keys, Keyframe::new(at, KV::Vec2([base[0] + by, base[1] + by])));
            }
        }
        Ok(replaced)
    })?;
    Ok(json!({
        "music": music.iter().map(|id| id.0).collect::<Vec<_>>(),
        "passages": spoken.len(),
        "seconds": spoken.iter().map(|(start, end)| end - start).sum::<f64>(),
        "replacedKeys": replaced,
    }))
}
