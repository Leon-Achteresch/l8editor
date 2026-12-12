use super::{CommandSpec, bad, comp_id, str_p};
use crate::{EngineError, Result, Session, query};
use l8engine_time::Tick;
use serde_json::{Value, json};
use std::io::Write;

const RATE: u32 = 16_000;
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

fn mono_pcm(stereo: &[f32]) -> Vec<u8> {
    stereo
        .chunks_exact(2)
        .flat_map(|pair| ((((pair[0] + pair[1]) * 0.5).clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16).to_le_bytes())
        .collect()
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
    let samples = (seconds * RATE as f64).round() as usize;
    let mut file = std::io::BufWriter::new(std::fs::File::create(path).map_err(|e| EngineError::Other(e.to_string()))?);
    let io = |e: std::io::Error| EngineError::Other(e.to_string());
    file.write_all(&wav_header(samples)).map_err(io)?;
    for first in (0..samples).step_by(CHUNK_FRAMES) {
        let frames = CHUNK_FRAMES.min(samples - first);
        let start = Tick::from_units(first as i64, RATE as i64);
        let mix = l8engine_render::audio::mix_comp(&s.project, s.footage.as_ref(), s.expr.as_deref(), cid, start, frames, RATE);
        file.write_all(&mono_pcm(&mix)).map_err(io)?;
    }
    file.flush().map_err(io)?;
    Ok(json!({"path": path, "seconds": seconds, "rate": RATE}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!("audio.speechMix", "Speech Mix", "{comp?, path: .wav} 16 kHz mono mix of the whole composition", speech_mix)]
}

#[cfg(test)]
mod tests;
