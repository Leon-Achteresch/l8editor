//! Whisper speech recognition with word timings, on candle.
//!
//! [`Whisper::load`] reads a Hugging Face `openai/whisper-*` checkpoint, [`Whisper::transcribe`]
//! turns 16 kHz mono samples into segments with words. Native only: the crate is empty on wasm32.
//! Decoding rules and word alignment follow OpenAI's reference code (MIT; see `NOTICE`).
#![cfg(not(target_arch = "wasm32"))]
#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::unimplemented, clippy::todo, clippy::unreachable)]

use std::fmt;

mod activity;
mod decode;
mod generation;
mod mel;
mod model;
mod nn;
mod timing;
mod tokenizer;
mod transcribe;
mod weights;

pub use generation::Generation;
pub use transcribe::{Segment, Transcript, Whisper, Word};

pub const RATE: u32 = 16_000;

#[derive(Debug, Clone, PartialEq)]
pub enum Error {
    Weights(String),
    Input(String),
    Cancelled,
    Compute(String),
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Weights(m) => write!(f, "Whisper weights: {m}"),
            Error::Input(m) => write!(f, "Whisper input: {m}"),
            Error::Cancelled => write!(f, "Whisper: cancelled"),
            Error::Compute(m) => write!(f, "Whisper compute: {m}"),
        }
    }
}

impl std::error::Error for Error {}

impl From<l8engine_sam2::Error> for Error {
    fn from(e: l8engine_sam2::Error) -> Error {
        Error::Compute(e.to_string())
    }
}

impl From<candle_core::Error> for Error {
    fn from(e: candle_core::Error) -> Error {
        Error::Compute(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;
