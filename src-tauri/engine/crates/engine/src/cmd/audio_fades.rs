//! Explicit clip envelope edits that leave the Audio Levels property intact.
use super::{CommandSpec, bad, layer_mut};
use crate::{Result, Session, cmd, query};
use l8engine_project::{AudioFades, ItemId, Layer, LayerId, MAX_AUDIO_FADE_MS, supports_audio_fades};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Clone, Copy, Deserialize)]
#[serde(deny_unknown_fields)]
struct Target {
    comp: u64,
    layer: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Read {
    target: Target,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Edit {
    target: Target,
    fades: AudioFades,
    revision: u64,
    project_epoch: u64,
}

fn invalid(message: &str) -> crate::EngineError {
    bad("audio.setFades", message)
}

fn clip(s: &Session, t: Target) -> Result<&Layer> {
    if s.state.active_comp != Some(ItemId(t.comp)) || s.state.selected_layers.as_slice() != [LayerId(t.layer)] {
        return Err(invalid("Genau einen Audioclip in der aktiven Komposition auswählen."));
    }
    let l = s.project.comp(ItemId(t.comp)).and_then(|c| c.layer(LayerId(t.layer))).ok_or_else(|| invalid("Audioclip fehlt."))?;
    if !supports_audio_fades(&s.project, l) {
        return Err(invalid("Fades sind für verfügbare reine Audioclips mit Vorwärtswiedergabe verfügbar."));
    }
    Ok(l)
}

fn read(s: &mut Session, params: &Value) -> Result<Value> {
    let request: Read = serde_json::from_value(params.clone()).map_err(|_| invalid("Explizites Clipziel fehlt."))?;
    let t = request.target;
    let l = clip(s, t)?;
    let duration = l.out_point - l.in_point;
    let [start, end] = l.audio_fades.effective(duration);
    Ok(json!({
        "target":{"comp":t.comp,"layer":t.layer},
        "revision":s.revision,"projectEpoch":s.script_ui.project_epoch,
        "fades":l.audio_fades,"locked":l.switches.locked,
        "duration":duration.seconds(),"effectiveIn":start.seconds(),"effectiveOut":end.seconds(),
    }))
}

fn set(s: &mut Session, params: &Value) -> Result<Value> {
    let r: Edit = serde_json::from_value(params.clone()).map_err(|_| invalid("Ziel, beide Dauern und gültiger Projektstand erforderlich."))?;
    if r.revision != s.revision || r.project_epoch != s.script_ui.project_epoch {
        return Err(invalid("Der Clip wurde geändert. Lade die Fades erneut."));
    }
    let l = clip(s, r.target)?;
    if l.switches.locked {
        return Err(invalid("Der Audioclip ist gesperrt."));
    }
    if r.fades.fade_in_ms > MAX_AUDIO_FADE_MS || r.fades.fade_out_ms > MAX_AUDIO_FADE_MS {
        return Err(invalid("Jede Dauer muss zwischen 0 und 60 Sekunden liegen."));
    }
    if l.audio_fades == r.fades {
        return Ok(json!({"changed":false}));
    }
    s.edit("Audio Clip Fades", None, |project, _| {
        layer_mut(project, ItemId(r.target.comp), LayerId(r.target.layer))?.audio_fades = r.fades;
        Ok(())
    })?;
    Ok(json!({"changed":true}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("audio.fadeState", "Audio Clip Fade Durations", "{target:{comp,layer}}", read),
        cmd!("audio.setFades", "Set Audio Clip Fades", [], None, "{target,fades,revision,projectEpoch}", super::always, set),
    ]
}

#[cfg(test)]
mod tests;
