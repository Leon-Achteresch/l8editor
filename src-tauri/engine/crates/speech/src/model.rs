//! The Whisper network: audio encoder and text decoder with its caches.

use candle_core::Tensor;
use candle_nn::ops::softmax_last_dim;
use rayon::prelude::*;

use crate::nn::{LayerNorm, Linear};
use crate::weights::Weights;
use crate::{Error, Result};

pub const AUDIO_POSITIONS: usize = 1500;
pub const TEXT_POSITIONS: usize = 448;
const HEAD: usize = 64;

const ATTENTION_ROWS: usize = 250;
const NOT_SUBNORMAL: f64 = 1e-30;

struct Conv(Linear);

impl Conv {
    fn load(w: &mut Weights, prefix: &str, input: usize, output: usize) -> Result<Conv> {
        let kernel = w.get(&format!("{prefix}.weight"), &[output, input, 3])?;
        let kernel = kernel.transpose(1, 2)?.contiguous()?.reshape((output, 3 * input))?;
        Ok(Conv(Linear::new(kernel, Some(w.get(&format!("{prefix}.bias"), &[output])?))))
    }

    fn forward(&self, x: &Tensor, stride: usize) -> Result<Tensor> {
        let (steps, width) = x.dims2()?;
        let padded = x.pad_with_zeros(0, 1, 1)?;
        let taps = (0..3).map(|tap| padded.narrow(0, tap, steps)).collect::<candle_core::Result<Vec<_>>>()?;
        let mut taps = Tensor::cat(&taps, 1)?;
        if stride > 1 {
            taps = taps.reshape((steps / stride, stride, 3 * width))?.narrow(1, 0, 1)?.squeeze(1)?.contiguous()?;
        }
        self.0.forward_gelu(&taps)
    }
}

struct Attention {
    query: Linear,
    key: Linear,
    value: Linear,
    out: Linear,
}

fn split_heads(x: &Tensor) -> Result<Tensor> {
    let (steps, width) = x.dims2()?;
    Ok(x.reshape((steps, width / HEAD, HEAD))?.transpose(0, 1)?.contiguous()?)
}

#[derive(Clone)]
struct Memory {
    key: Tensor,
    value: Tensor,
}

impl Attention {
    fn load(w: &mut Weights, prefix: &str, dim: usize) -> Result<Attention> {
        let mut linear = |name: &str, bias| Linear::load(w, &format!("{prefix}.{name}"), dim, dim, bias);
        Ok(Attention { query: linear("q_proj", true)?, key: linear("k_proj", false)?, value: linear("v_proj", true)?, out: linear("out_proj", true)? })
    }

    fn memory(&self, x: &Tensor) -> Result<Memory> {
        Ok(Memory { key: split_heads(&self.key.forward(x)?)?, value: split_heads(&self.value.forward(x)?)? })
    }

    fn attend(&self, x: &Tensor, memory: &Memory, mask: Option<&Tensor>, wanted: &[usize]) -> Result<(Tensor, Vec<Tensor>)> {
        let (steps, width) = x.dims2()?;
        let query = (split_heads(&self.query.forward(x)?)? / (HEAD as f64).sqrt())?;
        let blocks = steps.div_ceil(ATTENTION_ROWS);
        let parts = (0..width / HEAD * blocks)
            .into_par_iter()
            .map(|i| {
                let (head, first) = (i / blocks, i % blocks * ATTENTION_ROWS);
                let rows = ATTENTION_ROWS.min(steps - first);
                let mut scores = query.get(head)?.narrow(0, first, rows)?.matmul(&memory.key.get(head)?.t()?)?;
                if let Some(mask) = mask {
                    scores = (scores + mask.narrow(0, first, rows)?)?;
                }
                let mixed = (softmax_last_dim(&scores)? + NOT_SUBNORMAL)?.matmul(&memory.value.get(head)?)?;
                Ok((mixed, wanted.contains(&head).then_some(scores)))
            })
            .collect::<candle_core::Result<Vec<_>>>()?;
        let (mixed, scores): (Vec<Tensor>, Vec<Option<Tensor>>) = parts.into_iter().unzip();
        let mixed = Tensor::cat(&mixed, 0)?.reshape((width / HEAD, steps, HEAD))?.transpose(0, 1)?.contiguous()?.reshape((steps, width))?;
        Ok((self.out.forward(&mixed)?, scores.into_iter().flatten().collect()))
    }
}

struct FeedForward {
    norm: LayerNorm,
    wide: Linear,
    narrow: Linear,
}

impl FeedForward {
    fn load(w: &mut Weights, prefix: &str, dim: usize) -> Result<FeedForward> {
        Ok(FeedForward {
            norm: LayerNorm::load(w, &format!("{prefix}.final_layer_norm"), dim)?,
            wide: Linear::load(w, &format!("{prefix}.fc1"), dim, 4 * dim, true)?,
            narrow: Linear::load(w, &format!("{prefix}.fc2"), 4 * dim, dim, true)?,
        })
    }

    fn forward(&self, x: &Tensor) -> Result<Tensor> {
        Ok((x + self.narrow.forward(&self.wide.forward_gelu(&self.norm.forward(x)?)?)?)?)
    }
}

struct EncoderLayer {
    norm: LayerNorm,
    attention: Attention,
    feed: FeedForward,
}

struct DecoderLayer {
    norm: LayerNorm,
    attention: Attention,
    cross_norm: LayerNorm,
    cross: Attention,
    feed: FeedForward,
}

pub struct Network {
    conv1: Conv,
    conv2: Conv,
    audio_positions: Tensor,
    encoder: Vec<EncoderLayer>,
    encoder_norm: LayerNorm,
    tokens: Tensor,
    output: Linear,
    text_positions: Tensor,
    decoder: Vec<DecoderLayer>,
    decoder_norm: LayerNorm,
    pub bands: usize,
}

pub struct Cache {
    audio: Vec<Memory>,
    positions: usize,
    text: Vec<Option<Memory>>,
    length: usize,
}

impl Cache {
    pub fn is_whole(&self) -> bool {
        self.positions == AUDIO_POSITIONS
    }

    pub fn restart(&mut self) {
        self.text.iter_mut().for_each(|m| *m = None);
        self.length = 0;
    }
}

fn layers(w: &Weights, side: &str) -> usize {
    (0..).take_while(|i| w.contains(&format!("model.{side}.layers.{i}.fc1.weight"))).count()
}

fn causal_mask(steps: usize, before: usize, like: &Tensor) -> Result<Tensor> {
    let mask: Vec<f32> = (0..steps).flat_map(|row| (0..before + steps).map(move |col| if col > before + row { f32::NEG_INFINITY } else { 0.0 })).collect();
    Ok(Tensor::from_vec(mask, (steps, before + steps), like.device())?)
}

impl Network {
    pub fn load(w: &mut Weights, heads: &[[usize; 2]]) -> Result<Network> {
        let (vocabulary, dim) = match w.shape("model.decoder.embed_tokens.weight")? {
            [vocabulary, dim] if dim % HEAD == 0 && *dim > 0 => (*vocabulary, *dim),
            shape => return Err(Error::Weights(format!("unexpected embedding shape {shape:?}"))),
        };
        let bands = w.shape("model.encoder.conv1.weight")?.get(1).copied().unwrap_or(0);
        let (encoders, decoders) = (layers(w, "encoder"), layers(w, "decoder"));
        if encoders == 0 || heads.iter().any(|[layer, head]| *layer >= decoders || *head >= dim / HEAD) {
            return Err(Error::Weights("the alignment heads do not fit the checkpoint".into()));
        }
        let encoder = (0..encoders)
            .map(|i| {
                let prefix = format!("model.encoder.layers.{i}");
                Ok(EncoderLayer {
                    norm: LayerNorm::load(w, &format!("{prefix}.self_attn_layer_norm"), dim)?,
                    attention: Attention::load(w, &format!("{prefix}.self_attn"), dim)?,
                    feed: FeedForward::load(w, &prefix, dim)?,
                })
            })
            .collect::<Result<Vec<_>>>()?;
        let decoder = (0..decoders)
            .map(|i| {
                let prefix = format!("model.decoder.layers.{i}");
                Ok(DecoderLayer {
                    norm: LayerNorm::load(w, &format!("{prefix}.self_attn_layer_norm"), dim)?,
                    attention: Attention::load(w, &format!("{prefix}.self_attn"), dim)?,
                    cross_norm: LayerNorm::load(w, &format!("{prefix}.encoder_attn_layer_norm"), dim)?,
                    cross: Attention::load(w, &format!("{prefix}.encoder_attn"), dim)?,
                    feed: FeedForward::load(w, &prefix, dim)?,
                })
            })
            .collect::<Result<Vec<_>>>()?;
        let tokens = w.get("model.decoder.embed_tokens.weight", &[vocabulary, dim])?;
        Ok(Network {
            conv1: Conv::load(w, "model.encoder.conv1", bands, dim)?,
            conv2: Conv::load(w, "model.encoder.conv2", dim, dim)?,
            audio_positions: w.get("model.encoder.embed_positions.weight", &[AUDIO_POSITIONS, dim])?,
            encoder,
            encoder_norm: LayerNorm::load(w, "model.encoder.layer_norm", dim)?,
            output: Linear::new(tokens.clone(), None),
            tokens,
            text_positions: w.get("model.decoder.embed_positions.weight", &[TEXT_POSITIONS, dim])?,
            decoder,
            decoder_norm: LayerNorm::load(w, "model.decoder.layer_norm", dim)?,
            bands,
        })
    }

    pub fn encode(&self, mel: &Tensor, keep_going: &dyn Fn() -> bool) -> Result<Cache> {
        let heard = self.conv2.forward(&self.conv1.forward(mel, 1)?, 2)?;
        let positions = heard.dim(0)?;
        let mut x = (heard + self.audio_positions.narrow(0, 0, positions)?)?;
        for layer in &self.encoder {
            if !keep_going() {
                return Err(Error::Cancelled);
            }
            let normed = layer.norm.forward(&x)?;
            let heard = layer.attention.attend(&normed, &layer.attention.memory(&normed)?, None, &[])?.0;
            x = (x + heard)?;
            x = layer.feed.forward(&x)?;
        }
        let x = self.encoder_norm.forward(&x)?;
        let audio = self.decoder.iter().map(|layer| layer.cross.memory(&x)).collect::<Result<Vec<_>>>()?;
        Ok(Cache { audio, positions, text: vec![None; self.decoder.len()], length: 0 })
    }

    pub fn decode(&self, tokens: &[u32], cache: &mut Cache, heads: &[[usize; 2]]) -> Result<(Tensor, Vec<Tensor>)> {
        let steps = tokens.len();
        if steps == 0 || cache.length + steps > TEXT_POSITIONS {
            return Err(Error::Input("too many tokens".into()));
        }
        let ids = Tensor::new(tokens, self.tokens.device())?;
        let mut x = (self.tokens.index_select(&ids, 0)? + self.text_positions.narrow(0, cache.length, steps)?)?;
        let mask = if steps > 1 { Some(causal_mask(steps, cache.length, &x)?) } else { None };
        let mut attention = vec![];
        for (index, ((layer, audio), text)) in self.decoder.iter().zip(&cache.audio).zip(&mut cache.text).enumerate() {
            let normed = layer.norm.forward(&x)?;
            let fresh = layer.attention.memory(&normed)?;
            let memory = match text.take() {
                Some(old) => Memory { key: Tensor::cat(&[old.key, fresh.key], 1)?, value: Tensor::cat(&[old.value, fresh.value], 1)? },
                None => fresh,
            };
            x = (x + layer.attention.attend(&normed, &memory, mask.as_ref(), &[])?.0)?;
            *text = Some(memory);
            let wanted: Vec<usize> = heads.iter().filter(|[l, _]| *l == index).map(|[_, head]| *head).collect();
            let (heard, scores) = layer.cross.attend(&layer.cross_norm.forward(&x)?, audio, None, &wanted)?;
            attention.extend(scores);
            x = layer.feed.forward(&(x + heard)?)?;
        }
        cache.length += steps;
        Ok((self.decoder_norm.forward(&x)?, attention))
    }

    pub fn logits(&self, hidden: &Tensor) -> Result<Vec<f32>> {
        Ok(self.output.forward(&hidden.narrow(0, hidden.dim(0)? - 1, 1)?)?.flatten_all()?.to_vec1()?)
    }

    pub fn all_logits(&self, hidden: &Tensor) -> Result<Vec<Vec<f32>>> {
        Ok(self.output.forward(hidden)?.to_vec2()?)
    }
}
