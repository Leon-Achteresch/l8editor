use std::f64::consts::TAU;
use std::path::Path;
use std::sync::Arc;

use l8engine_export::render_queue::{AudioFormat, OutputFormat, OutputModule, RenderSettings, TimeSpan};
use l8engine_export::{Job, JobOptions, export};
use l8engine_media::MediaPool;
use l8engine_project::{Comp, Footage, FootageKind, ItemId, ItemKind, LayerSource, Project, build};
use l8engine_raster::Image;
use l8engine_render::FootageSource;
use l8engine_render::audio::{CEILING_DB, mix_comp};
use l8engine_time::{FrameRate, Tick};

const RATE: u32 = 48_000;
const SECONDS: f64 = 2.0;
const CODEC_OVERSHOOT_DB: f64 = 0.9;

struct Song;

impl FootageSource for Song {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, _: &Footage, start: Tick, frames: usize, rate: u32) -> Option<Vec<f32>> {
        let first = start.to_units_floor(i64::from(rate));
        let tone = |time: f64, hertz: f64| (time * hertz * TAU).sin();
        Some(
            (0..frames as i64)
                .flat_map(|index| {
                    let time = (first + index) as f64 / f64::from(rate);
                    let beat = (time * 2.0).fract();
                    let kick = tone(time, 55.0) * (-beat * 9.0).exp() * 0.95;
                    let chord = (tone(time, 220.0) + tone(time, 277.2) + tone(time, 329.6)) * 0.22;
                    let hat = tone(time, 7_300.0) * (-(time * 8.0).fract() * 30.0).exp() * 0.3;
                    [(kick + chord + hat) as f32, (kick + chord * 0.8 - hat) as f32]
                })
                .collect(),
        )
    }
}

fn loud_comp() -> (Project, ItemId) {
    let mut project = Project::default();
    let duration = Tick::from_seconds_f64(SECONDS);
    let footage = Footage { path: "song.wav".into(), kind: FootageKind::Audio, duration, has_audio: true, ..Default::default() };
    let item = project.add_item("Song", Default::default(), None, ItemKind::Footage(footage));
    let mut comp = Comp::new(64, 48, FrameRate::new(30, 1), duration);
    comp.layers.push(build::layer(&mut project, &comp, "Song", LayerSource::Footage { item }, (64, 48), None));
    let comp = project.add_item("Comp", Default::default(), None, ItemKind::Comp(comp.into()));
    (project, comp)
}

fn peak_db(samples: &[f32]) -> f64 {
    20.0 * f64::from(samples.iter().fold(0.0f32, |most, sample| most.max(sample.abs()))).log10()
}

fn exported(folder: &Path, format: OutputFormat, audio_format: AudioFormat, name: &str) -> f64 {
    let (project, comp) = loud_comp();
    let path = folder.join(name);
    let output = OutputModule { audio_format, audio_sample_rate: RATE, ..OutputModule::for_format(format) };
    let job = Job {
        project: &project,
        footage: &Song,
        expr: None,
        accel: None,
        comp,
        settings: &RenderSettings { time_span: TimeSpan::LengthOfComp, ..Default::default() },
        output: &output,
        path: &path.to_string_lossy(),
        sink: None,
        nested_switches: true,
        options: JobOptions::default(),
    };
    assert!(export(&job, &mut |_| true).unwrap().audio, "{name}");
    let footage = l8engine_media::probe(&path).unwrap();
    let samples = MediaPool::new().audio_samples(&footage, Tick::ZERO, (SECONDS * f64::from(RATE)) as usize, RATE);
    peak_db(&samples)
}

#[test]
fn a_mix_that_is_too_loud_leaves_every_export_below_full_scale() {
    let (project, comp) = loud_comp();
    let raw = mix_comp(&project, &Song, None, comp, Tick::ZERO, (SECONDS * f64::from(RATE)) as usize, RATE);
    assert!(peak_db(&raw) > 3.0, "{}", peak_db(&raw));
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/test-out/export-master-ceiling");
    std::fs::create_dir_all(&folder).unwrap();
    for (format, audio_format, name, most) in [
        (OutputFormat::Wav, AudioFormat::F32, "float.wav", 0.001),
        (OutputFormat::Wav, AudioFormat::S16, "pcm.wav", 0.001),
        (OutputFormat::H264, AudioFormat::S16, "movie.mp4", CODEC_OVERSHOOT_DB),
        (OutputFormat::WebM, AudioFormat::S16, "movie.webm", CODEC_OVERSHOOT_DB),
    ] {
        let peak = exported(&folder, format, audio_format, name);
        eprintln!("{name}: {peak:.2} dBFS");
        assert!(peak <= CEILING_DB + most && peak > CEILING_DB - 0.5, "{name}: {peak:.2} dBFS");
    }
}
