use std::fs::{File, OpenOptions};
use std::io::{BufWriter, Write};
use std::path::Path;

use filmcraft_isobmff::{Brand, Edit, Mp4Writer, TrackConfig, WriteSample, WriterOptions};
use l8engine_project::render_queue::{AudioFormat, Channels, ProResProfile};
use l8engine_time::FrameRate;

use crate::encode::{H264, Packet, ProRes, VideoEncoder, enc, mux_err, pcm_bytes, tag_bt709_limited};
use crate::webm::wav_file;
use crate::{ExportError, Result, io};

const MAX_SIDE: u32 = 8_192;
const STEREO: u16 = 2;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Movie {
    H264 { kbps: u32 },
    ProRes4444,
}

pub struct FrameWriter {
    encoder: Box<dyn VideoEncoder>,
    muxer: Mp4Writer<BufWriter<File>>,
    track: Option<usize>,
    movie_timescale: i128,
    bytes_per_frame: usize,
    rate: FrameRate,
    frames: u64,
    written: u64,
}

impl FrameWriter {
    pub fn create(path: &Path, movie: Movie, (width, height): (u32, u32), rate: FrameRate, frames: u64) -> Result<Self> {
        let even = width.is_multiple_of(2) && height.is_multiple_of(2);
        if width == 0 || height == 0 || width.max(height) > MAX_SIDE || !even || frames == 0 || rate.num <= 0 || rate.den <= 0 {
            return Err(ExportError::Unsupported(format!("{width}×{height}, {frames} frames at {}/{} fps", rate.num, rate.den)));
        }
        let (encoder, brand): (Box<dyn VideoEncoder>, Brand) = match movie {
            Movie::H264 { kbps } => (Box::new(H264::new(width, height, rate, kbps)?), Brand::Mp4),
            Movie::ProRes4444 => (Box::new(ProRes::new(width, height, ProResProfile::P4444, Channels::Rgba)), Brand::Mov),
        };
        let options = WriterOptions::new(brand);
        let movie_timescale = i128::from(options.movie_timescale.max(1));
        let file = OpenOptions::new().write(true).create_new(true).open(path).map_err(io)?;
        let muxer = Mp4Writer::new(BufWriter::new(file), options).map_err(mux_err)?;
        Ok(Self { encoder, muxer, track: None, movie_timescale, bytes_per_frame: width as usize * height as usize * 4, rate, frames, written: 0 })
    }

    pub fn frame(&mut self, rgba: &[u8]) -> Result<()> {
        if rgba.len() != self.bytes_per_frame || self.written == self.frames {
            return Err(enc(format!("frame {} of {} has {} bytes, expected {}", self.written + 1, self.frames, rgba.len(), self.bytes_per_frame)));
        }
        let packets = self.encoder.encode(rgba, self.written)?;
        self.written += 1;
        self.write(packets)
    }

    pub fn finish(mut self) -> Result<u64> {
        if self.written != self.frames {
            return Err(enc(format!("{} of {} frames", self.written, self.frames)));
        }
        let rest = self.encoder.flush()?;
        self.write(rest)?;
        let mut out = self.muxer.finish().map_err(mux_err)?;
        out.flush().map_err(io)?;
        let file = out.into_inner().map_err(io)?;
        file.sync_all().map_err(io)?;
        Ok(file.metadata().map_err(io)?.len())
    }

    fn write(&mut self, packets: Vec<Packet>) -> Result<()> {
        let track = match self.track {
            Some(track) => track,
            None => self.start_track()?,
        };
        for packet in packets {
            let sample = WriteSample { data: &packet.data, duration: self.rate.den as u32, composition_offset: packet.cto, is_sync: packet.key };
            self.muxer.write_sample(track, sample).map_err(mux_err)?;
        }
        Ok(())
    }

    fn start_track(&mut self) -> Result<usize> {
        let mut entry = self.encoder.sample_entry();
        tag_bt709_limited(&mut entry);
        let mut config = TrackConfig::new(entry, self.rate.num as u32);
        if let Some(start) = self.encoder.media_start() {
            let units = i128::from(self.frames) * i128::from(self.rate.den) * self.movie_timescale;
            let length = (units + i128::from(self.rate.num) / 2) / i128::from(self.rate.num);
            config.edits = vec![Edit { segment_duration: length as u64, media_time: start, media_rate: 0x10000 }];
        }
        let track = self.muxer.add_track(config).map_err(mux_err)?;
        self.track = Some(track);
        Ok(track)
    }
}

pub fn stereo_wav(samples: &[f32], rate: u32) -> Vec<u8> {
    wav_file(&pcm_bytes(samples, AudioFormat::S24, false), STEREO, AudioFormat::S24, rate)
}
