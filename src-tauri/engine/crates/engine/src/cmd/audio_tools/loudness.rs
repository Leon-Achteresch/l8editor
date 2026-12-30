use l8engine_keyframe::Value as KV;
use l8engine_project::{ItemId, Layer, LayerId};
use l8engine_render::audio::audible;
use serde_json::{Value, json};

use super::super::{bad, f_p, unlocked};
use super::mix::{RATE, Sounds, chosen, render_from};
use crate::{EngineError, Result, Session};

const ABSOLUTE_GATE: f64 = -70.0;
const RELATIVE_GATE: f64 = -10.0;
const SOCIAL_TARGET: f64 = -14.0;
const PEAK_LIMIT: f64 = -1.0;
const STEP_SECONDS: f64 = 0.1;
const STEPS_PER_BLOCK: usize = 4;

#[derive(Clone, Copy, Default)]
struct Biquad {
    b: [f64; 3],
    a: [f64; 2],
    z: [f64; 2],
}

impl Biquad {
    fn run(&mut self, x: f64) -> f64 {
        let y = self.b[0] * x + self.z[0];
        self.z[0] = self.b[1] * x - self.a[0] * y + self.z[1];
        self.z[1] = self.b[2] * x - self.a[1] * y;
        y
    }

    fn shelf(rate: f64) -> Biquad {
        let (f0, gain, q) = (1_681.974_450_955_533, 3.999_843_853_973_347, 0.707_175_236_955_419_6);
        let k = (std::f64::consts::PI * f0 / rate).tan();
        let vh = 10f64.powf(gain / 20.0);
        let vb = vh.powf(0.499_666_774_154_541_6);
        let a0 = 1.0 + k / q + k * k;
        Biquad {
            b: [(vh + vb * k / q + k * k) / a0, 2.0 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
            a: [2.0 * (k * k - 1.0) / a0, (1.0 - k / q + k * k) / a0],
            z: [0.0; 2],
        }
    }

    fn high_pass(rate: f64) -> Biquad {
        let (f0, q) = (38.135_470_876_024_44, 0.500_327_037_323_877_3);
        let k = (std::f64::consts::PI * f0 / rate).tan();
        let a0 = 1.0 + k / q + k * k;
        Biquad { b: [1.0, -2.0, 1.0], a: [2.0 * (k * k - 1.0) / a0, (1.0 - k / q + k * k) / a0], z: [0.0; 2] }
    }
}

pub(super) struct Meter {
    filters: [[Biquad; 2]; 2],
    step: usize,
    filled: usize,
    sum: f64,
    steps: Vec<f64>,
    peak: f32,
}

impl Meter {
    pub(super) fn new(rate: u32) -> Meter {
        let rate = f64::from(rate);
        let pair = [Biquad::shelf(rate), Biquad::high_pass(rate)];
        Meter { filters: [pair, pair], step: (rate * STEP_SECONDS).round() as usize, filled: 0, sum: 0.0, steps: vec![], peak: 0.0 }
    }

    pub(super) fn feed(&mut self, stereo: &[f32]) {
        for frame in stereo.as_chunks::<2>().0 {
            for (channel, sample) in frame.iter().enumerate() {
                self.peak = self.peak.max(sample.abs());
                let shaped = self.filters[channel][0].run(f64::from(*sample));
                let weighted = self.filters[channel][1].run(shaped);
                self.sum += weighted * weighted;
            }
            self.filled += 1;
            if self.filled == self.step {
                self.steps.push(self.sum / self.step as f64);
                self.filled = 0;
                self.sum = 0.0;
            }
        }
    }

    pub(super) fn integrated(&self) -> Option<f64> {
        let loudness = |power: f64| -0.691 + 10.0 * power.log10();
        let mean = |blocks: &[f64]| blocks.iter().sum::<f64>() / blocks.len() as f64;
        let blocks: Vec<f64> = if self.steps.len() < STEPS_PER_BLOCK {
            if self.steps.is_empty() { vec![] } else { vec![mean(&self.steps)] }
        } else {
            self.steps.windows(STEPS_PER_BLOCK).map(mean).collect()
        };
        let loud: Vec<f64> = blocks.into_iter().filter(|power| loudness(*power) > ABSOLUTE_GATE).collect();
        if loud.is_empty() {
            return None;
        }
        let gate = loudness(mean(&loud)) + RELATIVE_GATE;
        let gated: Vec<f64> = loud.into_iter().filter(|power| loudness(*power) > gate).collect();
        (!gated.is_empty()).then(|| loudness(mean(&gated)))
    }

    pub(super) fn peak_db(&self) -> f64 {
        20.0 * f64::from(self.peak.max(1e-6)).log10()
    }
}

struct Reading {
    integrated: Option<f64>,
    peak: f64,
    seconds: f64,
}

impl Reading {
    fn shown(&self) -> Value {
        json!({"integrated": self.integrated, "peak": self.peak, "seconds": self.seconds})
    }
}

impl Session {
    pub fn loudness_job(&self, comp: ItemId) -> impl FnOnce() -> Result<Value> + Send + use<> {
        let sounds = Sounds::of(self);
        move || read(&sounds, comp, None, "audio.loudness").map(|reading| reading.shown())
    }
}

fn read(s: &Sounds, cid: ItemId, layers: Option<&[LayerId]>, cmd: &str) -> Result<Reading> {
    let mut meter = Meter::new(RATE);
    let span = render_from(s, cid, layers, RATE, cmd, &mut |samples| meter.feed(samples))?;
    Ok(Reading { integrated: meter.integrated(), peak: meter.peak_db(), seconds: span.frames as f64 / f64::from(RATE) })
}

pub(super) fn measure(s: &mut Session, p: &Value) -> Result<Value> {
    let (cid, layers) = chosen(s, p)?;
    read(&Sounds::of(s), cid, layers.as_deref(), "audio.loudness").map(|reading| reading.shown())
}

pub(super) fn add_gain(layer: &mut Layer, db: f64) -> bool {
    let Some(levels) = layer.props.sub_mut("audio").and_then(|audio| audio.get_mut("levels")) else { return false };
    let louder = |value: &KV| {
        let [left, right] = value.as_vec2();
        KV::Vec2([left + db, right + db])
    };
    levels.value = louder(&levels.value);
    for key in &mut levels.keys {
        key.value = louder(&key.value);
    }
    true
}

pub(super) fn normalize(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "audio.normalize";
    let target = f_p(p, "target").unwrap_or(SOCIAL_TARGET);
    let limit = f_p(p, "peak").unwrap_or(PEAK_LIMIT);
    if !(-60.0..=0.0).contains(&target) || !(-20.0..=0.0).contains(&limit) {
        return Err(bad(CMD, "target must be -60 to 0 LUFS and peak -20 to 0 dBFS"));
    }
    let (cid, layers) = chosen(s, p)?;
    let layers = layers.map(|ids| unlocked(s, cid, ids, CMD)).transpose()?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?;
    let sounding = |id: &LayerId| comp.layer(*id).is_some_and(|layer| audible(&s.project, layer));
    let jobs: Vec<(Option<Vec<LayerId>>, Vec<LayerId>)> = match layers {
        Some(ids) => ids.into_iter().filter(sounding).map(|id| (Some(vec![id]), vec![id])).collect(),
        None => {
            if let Some(layer) = comp.layers.iter().find(|layer| layer.switches.locked && sounding(&layer.id)) {
                return Err(bad(CMD, format!("the audible clip “{}” is locked", layer.name)));
            }
            vec![(None, comp.layers.iter().map(|layer| layer.id).filter(sounding).collect())]
        }
    };
    let sounds = Sounds::of(s);
    let mut plans = vec![];
    for (measured, changed) in jobs {
        let reading = read(&sounds, cid, measured.as_deref(), CMD)?;
        let Some(integrated) = reading.integrated else { continue };
        let gain = (target - integrated).min(limit - reading.peak);
        plans.push((changed, gain, integrated, gain < target - integrated - 0.05));
    }
    if plans.is_empty() {
        return Err(bad(CMD, "there is nothing loud enough to measure"));
    }
    s.edit("Match Loudness", None, |project, _| {
        let comp = project.comp_mut(cid).ok_or(EngineError::NoComp)?;
        for (ids, gain, _, _) in &plans {
            for layer in comp.layers.iter_mut_where(|layer| ids.contains(&layer.id)) {
                add_gain(layer, *gain);
            }
        }
        Ok(())
    })?;
    Ok(json!({"target": target, "changes": plans.iter().map(|(ids, gain, before, limited)| json!({
        "layers": ids.iter().map(|id| id.0).collect::<Vec<_>>(), "gain": gain, "before": before, "after": before + gain, "limitedByPeak": limited,
    })).collect::<Vec<_>>()}))
}
