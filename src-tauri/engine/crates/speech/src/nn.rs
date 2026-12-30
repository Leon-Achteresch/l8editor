//! Linear and layer norm layers: SAM 2's parallel kernels on Whisper's checkpoint names.

use candle_core::{CpuStorage, Storage, Tensor};
use l8engine_sam2::nn::{apply, apply_gelu, gelu};
use rayon::prelude::*;

use crate::weights::Weights;
use crate::{Error, Result};

const EPS: f32 = 1e-5;
const LANES: usize = 16;
const TASK: usize = 128 * 1024;

fn dot(a: &[f32], b: &[f32]) -> f32 {
    let (a, b) = (a.as_chunks::<LANES>(), b.as_chunks::<LANES>());
    let mut sums = [0.0; LANES];
    for (x, y) in a.0.iter().zip(b.0) {
        for i in 0..LANES {
            sums[i] += x[i] * y[i];
        }
    }
    sums.iter().sum::<f32>() + a.1.iter().zip(b.1).map(|(x, y)| x * y).sum::<f32>()
}

pub struct Linear(candle_nn::Linear);

impl Linear {
    pub fn load(w: &mut Weights, prefix: &str, input: usize, output: usize, bias: bool) -> Result<Linear> {
        let bias = if bias { Some(w.get(&format!("{prefix}.bias"), &[output])?) } else { None };
        Ok(Linear::new(w.get(&format!("{prefix}.weight"), &[output, input])?, bias))
    }

    pub fn new(weight: Tensor, bias: Option<Tensor>) -> Linear {
        Linear(candle_nn::Linear::new(weight, bias))
    }

    pub fn forward(&self, x: &Tensor) -> Result<Tensor> {
        if x.dim(0)? == 1 { self.one(x) } else { Ok(apply(&self.0, x)?) }
    }

    pub fn forward_gelu(&self, x: &Tensor) -> Result<Tensor> {
        if x.dim(0)? == 1 { Ok(gelu(&self.one(x)?)?) } else { Ok(apply_gelu(&self.0, x)?) }
    }

    fn one(&self, x: &Tensor) -> Result<Tensor> {
        let (outputs, inputs) = self.0.weight().dims2()?;
        let x: Vec<f32> = x.flatten_all()?.to_vec1()?;
        let (storage, layout) = self.0.weight().storage_and_layout();
        let weights = match (&*storage, layout.contiguous_offsets()) {
            (Storage::Cpu(CpuStorage::F32(data)), Some((from, to))) => data.get(from..to),
            _ => None,
        };
        let weights = weights.ok_or_else(|| Error::Compute("a layer is not plain f32 memory".into()))?;
        let rows = (TASK / inputs).max(1);
        let mut out = vec![0.0; outputs];
        out.par_chunks_mut(rows).zip(weights.par_chunks(rows * inputs)).for_each(|(out, weights)| {
            out.iter_mut().zip(weights.chunks_exact(inputs)).for_each(|(y, row)| *y = dot(row, &x));
        });
        let y = Tensor::from_vec(out, (1, outputs), self.0.weight().device())?;
        Ok(match self.0.bias() {
            Some(bias) => y.broadcast_add(bias)?,
            None => y,
        })
    }
}

pub struct LayerNorm {
    weight: Tensor,
    bias: Tensor,
}

impl LayerNorm {
    pub fn load(w: &mut Weights, prefix: &str, dim: usize) -> Result<LayerNorm> {
        Ok(LayerNorm { weight: w.get(&format!("{prefix}.weight"), &[dim])?, bias: w.get(&format!("{prefix}.bias"), &[dim])? })
    }

    pub fn forward(&self, x: &Tensor) -> Result<Tensor> {
        Ok(candle_nn::ops::layer_norm(&x.contiguous()?, &self.weight, &self.bias, EPS)?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use candle_core::Device;

    #[test]
    fn a_single_row_gives_the_same_as_a_batch() {
        let values = |count: usize, step: f32| (0..count).map(|i| (i as f32 * step).sin()).collect::<Vec<f32>>();
        let weight = Tensor::from_vec(values(700 * 300, 0.37), (700, 300), &Device::Cpu).unwrap();
        let layer = Linear::new(weight, Some(Tensor::from_vec(values(700, 0.11), 700, &Device::Cpu).unwrap()));
        let x = Tensor::from_vec(values(2 * 300, 0.23), (2, 300), &Device::Cpu).unwrap();
        for apply in [Linear::forward, Linear::forward_gelu] {
            let both = apply(&layer, &x).unwrap().to_vec2::<f32>().unwrap();
            let last = apply(&layer, &x.narrow(0, 1, 1).unwrap()).unwrap().to_vec2::<f32>().unwrap();
            assert!(both[1].iter().zip(&last[0]).all(|(a, b)| (a - b).abs() < 1e-3));
        }
    }
}
