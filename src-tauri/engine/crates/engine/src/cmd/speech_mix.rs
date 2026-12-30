use super::{CommandSpec, bad, comp_id, str_p};
use crate::{EngineError, Result, Session, query};
use l8engine_project::{Footage, ItemId, Project};
use l8engine_render::{ExprHost, FootageSource};
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::sync::Arc;

pub(super) const RATE: u32 = 16_000;
const CHUNK_FRAMES: usize = RATE as usize;
const MAX_SECONDS: f64 = 600.0;

fn wav_header(samples: usize) -> Vec<u8> {
    let data = (samples * 2) as u32;
    let mut out = Vec::with_capacity(44);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&RATE.to_le_bytes());
    out.extend_from_slice(&(RATE * 2).to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data.to_le_bytes());
    out
}

fn mono(stereo: &[f32]) -> impl Iterator<Item = i16> {
    stereo.as_chunks::<2>().0.iter().map(|[left, right]| (((left + right) * 0.5).clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16)
}

pub(super) enum Spoken {
    Comp(ItemId),
    Item(ItemId, Box<Footage>),
}

pub(super) struct Mix {
    project: Arc<Project>,
    footage: Arc<dyn FootageSource>,
    expr: Option<Arc<dyn ExprHost>>,
    spoken: Spoken,
    pub(super) samples: usize,
}

impl Mix {
    pub(super) fn new(s: &Session, spoken: Spoken, seconds: f64) -> Mix {
        Mix { project: s.project.clone(), footage: s.footage.clone(), expr: s.expr.clone(), spoken, samples: (seconds * f64::from(RATE)).round() as usize }
    }

    pub(super) fn read(&self, mut chunk: impl FnMut(&mut dyn Iterator<Item = i16>) -> bool) -> bool {
        (0..self.samples).step_by(CHUNK_FRAMES).all(|first| {
            let frames = CHUNK_FRAMES.min(self.samples - first);
            let start = Tick::from_units(first as i64, i64::from(RATE));
            let footage = self.footage.as_ref();
            let stereo = match &self.spoken {
                Spoken::Comp(comp) => l8engine_render::audio::mix_comp(&self.project, footage, self.expr.as_deref(), *comp, start, frames, RATE),
                Spoken::Item(item, media) => footage.audio(*item, media, start, frames, RATE).unwrap_or_else(|| vec![0.0; frames * 2]),
            };
            chunk(&mut mono(&stereo))
        })
    }
}

fn speech_mix(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let path = str_p(p, "path").filter(|path| path.ends_with(".wav")).ok_or_else(|| bad("audio.speechMix", "path: a .wav file"))?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let seconds = comp.duration.seconds();
    if seconds > MAX_SECONDS {
        return Err(bad("audio.speechMix", "the composition is longer than 10 minutes"));
    }
    if !l8engine_render::audio::comp_has_audio(&s.project, cid) {
        return Err(bad("audio.speechMix", "the composition has no audio"));
    }
    let mix = Mix::new(s, Spoken::Comp(cid), seconds);
    let mut file = wav_header(mix.samples);
    mix.read(|chunk| {
        file.extend(chunk.flat_map(i16::to_le_bytes));
        true
    });
    s.write_output(path, &file)?;
    Ok(json!({"path": path, "seconds": seconds, "rate": RATE}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!("audio.speechMix", "Speech Mix", "{comp?, path: .wav} 16 kHz mono mix of the whole composition", speech_mix)]
}

#[cfg(test)]
mod tests;
