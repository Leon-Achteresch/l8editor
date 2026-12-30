//! Whisper's log-mel front end: 25 ms Hann windows every 10 ms, Slaney mel filters.

use candle_core::{Device, Tensor};

use crate::Result;

pub const HOP: usize = 160;
pub const FRAMES: usize = 3000;
const FFT: usize = 400;
const BINS: usize = FFT / 2 + 1;
const TOP_HZ: f64 = 8000.0;
const RANGE: f32 = 8.0;

pub struct Mel {
    basis: Tensor,
    filters: Tensor,
}

fn hz_to_mel(hz: f64) -> f64 {
    if hz < 1000.0 { hz * 3.0 / 200.0 } else { 15.0 + (hz / 1000.0).ln() * 27.0 / 6.4f64.ln() }
}

fn mel_to_hz(mel: f64) -> f64 {
    if mel < 15.0 { mel * 200.0 / 3.0 } else { 1000.0 * ((mel - 15.0) * 6.4f64.ln() / 27.0).exp() }
}

fn filters(bands: usize) -> Vec<f32> {
    let edge = |i: usize| mel_to_hz(hz_to_mel(TOP_HZ) * i as f64 / (bands + 1) as f64);
    let mut out = vec![0.0; BINS * bands];
    for band in 0..bands {
        let (low, mid, high) = (edge(band), edge(band + 1), edge(band + 2));
        for bin in 0..BINS {
            let hz = bin as f64 * TOP_HZ / (BINS - 1) as f64;
            let height = ((hz - low) / (mid - low)).min((high - hz) / (high - mid)).max(0.0);
            out[bin * bands + band] = (height * 2.0 / (high - low)) as f32;
        }
    }
    out
}

fn basis() -> Vec<f32> {
    let mut out = Vec::with_capacity(FFT * BINS * 2);
    for n in 0..FFT {
        let turn = std::f64::consts::TAU / FFT as f64;
        let hann = 0.5 - 0.5 * (turn * n as f64).cos();
        out.extend((0..BINS).map(|k| (hann * (turn * (n * k % FFT) as f64).cos()) as f32));
        out.extend((0..BINS).map(|k| (hann * (turn * (n * k % FFT) as f64).sin()) as f32));
    }
    out
}

fn sample(pcm: &[i16], at: i64) -> f32 {
    pcm.get(at.unsigned_abs() as usize).map_or(0.0, |s| f32::from(*s) / 32768.0)
}

impl Mel {
    pub fn new(bands: usize) -> Result<Mel> {
        Ok(Mel { basis: Tensor::from_vec(basis(), (FFT, 2 * BINS), &Device::Cpu)?, filters: Tensor::from_vec(filters(bands), (BINS, bands), &Device::Cpu)? })
    }

    pub fn log(&self, pcm: &[i16], seek: usize, count: usize) -> Result<Tensor> {
        let start = (seek * HOP) as i64 - (FFT / 2) as i64;
        let frames: Vec<f32> = (0..count).flat_map(|f| (0..FFT).map(move |n| start + (f * HOP + n) as i64)).map(|at| sample(pcm, at)).collect();
        let spectrum = Tensor::from_vec(frames, (count, FFT), &Device::Cpu)?.matmul(&self.basis)?.sqr()?;
        let power = (spectrum.narrow(1, 0, BINS)? + spectrum.narrow(1, BINS, BINS)?)?;
        Ok((power.matmul(&self.filters)?.clamp(1e-10f32, f32::MAX)?.log()? / std::f64::consts::LN_10)?)
    }

    pub fn loudest(&self, pcm: &[i16]) -> Result<f32> {
        let mut max = f32::NEG_INFINITY;
        for seek in (0..pcm.len().div_ceil(HOP)).step_by(FRAMES) {
            max = max.max(self.log(pcm, seek, FRAMES)?.max_all()?.to_scalar()?);
        }
        Ok(max)
    }

    pub fn normalized(&self, pcm: &[i16], seek: usize, count: usize, loudest: f32) -> Result<Tensor> {
        Ok(((self.log(pcm, seek, count)?.clamp(loudest - RANGE, f32::MAX)? + 4.0)? / 4.0)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_match_the_published_ones() {
        let f = filters(80);
        let at = |band: usize, bin: usize| f[bin * 80 + band];
        for (band, bin, expected) in [(0, 1, 0.024_862_595), (1, 1, 0.001_990_82), (1, 2, 0.022_871_77), (79, 192, 0.003_164_712), (79, 199, 0.000_448_759)] {
            assert!((at(band, bin) - expected).abs() < 1e-6, "{band} {bin} {}", at(band, bin));
        }
        assert_eq!(at(0, 0), 0.0);
    }

    #[test]
    fn a_tone_lights_the_band_around_its_frequency() {
        let pcm: Vec<i16> = (0..16_000).map(|i| ((i as f32 * std::f32::consts::TAU * 1000.0 / 16_000.0).sin() * 16_000.0) as i16).collect();
        let mel = Mel::new(80).unwrap();
        let log = mel.log(&pcm, 0, FRAMES).unwrap();
        assert_eq!(log.dims(), [FRAMES, 80]);
        let frame = log.get(50).unwrap().to_vec1::<f32>().unwrap();
        let loudest = (0..80).max_by(|a, b| frame[*a].total_cmp(&frame[*b])).unwrap();
        let center = mel_to_hz(hz_to_mel(TOP_HZ) * (loudest + 1) as f64 / 81.0);
        assert!((center - 1000.0).abs() < 40.0, "{center}");
        assert_eq!(log.get(2000).unwrap().to_vec1::<f32>().unwrap(), vec![-10.0; 80]);
        let normal = mel.normalized(&pcm, 0, FRAMES, mel.loudest(&pcm).unwrap()).unwrap();
        let span = normal.max_all().unwrap().to_scalar::<f32>().unwrap() - normal.min_all().unwrap().to_scalar::<f32>().unwrap();
        assert!((span - 2.0).abs() < 1e-4);
    }

    #[test]
    fn a_later_window_starts_at_its_own_offset() {
        let pcm: Vec<i16> = (0..80_000).map(|i| ((i as f32 * 0.2).sin() * (i % 9_000) as f32) as i16).collect();
        let mel = Mel::new(80).unwrap();
        let (whole, later) = (mel.log(&pcm, 0, FRAMES).unwrap(), mel.log(&pcm, 120, FRAMES).unwrap());
        let (a, b) = (whole.get(150).unwrap().to_vec1::<f32>().unwrap(), later.get(30).unwrap().to_vec1::<f32>().unwrap());
        assert!(a.iter().zip(&b).all(|(a, b)| (a - b).abs() < 1e-3));
    }
}
