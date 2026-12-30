use std::path::{Path, PathBuf};

use l8engine_export::{FrameWriter, Movie, stereo_wav};
use l8engine_media::MediaPool;
use l8engine_project::AlphaMode;
use l8engine_time::{FrameRate, Tick};

const PATCH: u32 = 48;
const COLOURS: [[u8; 3]; 12] = [
    [0, 0, 0],
    [255, 255, 255],
    [128, 128, 128],
    [216, 69, 46],
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 243, 226],
    [12, 34, 56],
    [250, 200, 20],
    [90, 30, 140],
    [30, 160, 150],
];
const COLUMNS: u32 = 4;
const SIZE: (u32, u32) = (PATCH * COLUMNS, PATCH * 3);
const FRAMES: u64 = 9;
const RATE: FrameRate = FrameRate { num: 30_000, den: 1_001 };

fn out(name: &str) -> PathBuf {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/test-out/export/frame-writer");
    std::fs::create_dir_all(&folder).expect("mkdir");
    let path = folder.join(name);
    let _ = std::fs::remove_file(&path);
    path
}

fn colour_at(index: u32, frame: u64) -> [u8; 3] {
    COLOURS[(index as usize + frame as usize) % COLOURS.len()]
}

fn picture(frame: u64, alpha: impl Fn(u32) -> u8) -> Vec<u8> {
    let at = |x: u32, y: u32| y / PATCH * COLUMNS + x / PATCH;
    let pixels = (0..SIZE.1).flat_map(|y| (0..SIZE.0).map(move |x| at(x, y)));
    pixels.flat_map(|index| {
        let [red, green, blue] = colour_at(index, frame);
        [red, green, blue, alpha(index)]
    }).collect()
}

fn written(name: &str, movie: Movie, alpha: impl Fn(u32) -> u8) -> PathBuf {
    let path = out(name);
    let mut writer = FrameWriter::create(&path, movie, SIZE, RATE, FRAMES).expect("create");
    for frame in 0..FRAMES {
        writer.frame(&picture(frame, &alpha)).expect("frame");
    }
    let bytes = writer.finish().expect("finish");
    assert_eq!(bytes, std::fs::metadata(&path).expect("file").len());
    path
}

fn check(path: &Path, tolerance: f32, alpha: impl Fn(u32) -> u8) {
    let mut footage = l8engine_media::probe(path).expect("probe");
    footage.alpha = AlphaMode::Straight;
    assert_eq!((footage.width, footage.height, footage.frame_rate), (SIZE.0, SIZE.1, RATE));
    assert_eq!(footage.frame_rate.frame_at(footage.duration - Tick(1)) + 1, FRAMES as i64);
    let pool = MediaPool::new();
    for frame in 0..FRAMES {
        let image = pool.frame_at(&footage, RATE.tick_of(frame as i64)).expect("decode");
        for index in 0..COLOURS.len() as u32 {
            let (x, y) = (index % COLUMNS * PATCH + PATCH / 2, index / COLUMNS * PATCH + PATCH / 2);
            let seen = image.data[image.idx(x, y)];
            let share = f32::from(alpha(index)) / 255.0;
            let wanted = colour_at(index, frame).map(|value| f32::from(value) * share);
            assert!((seen[3] - share).abs() * 255.0 <= tolerance, "frame {frame} patch {index}: alpha {} for {share}", seen[3]);
            for (seen, wanted) in seen.iter().zip(wanted) {
                assert!((seen * 255.0 - wanted).abs() <= tolerance, "frame {frame} patch {index}: {} for {wanted}", seen * 255.0);
            }
        }
    }
}

#[test]
fn h264_keeps_flat_colours_and_every_frame() {
    let kbps = (f64::from(SIZE.0 * SIZE.1) * RATE.as_f64() * 0.2 / 1000.0) as u32;
    check(&written("farben.mp4", Movie::H264 { kbps }, |_| 255), 4.0, |_| 255);
}

#[test]
fn prores_keeps_colours_and_straight_alpha() {
    let alpha = |index: u32| [255, 128, 0, 64][index as usize % 4];
    check(&written("farben.mov", Movie::ProRes4444, alpha), 2.0, alpha);
}

#[test]
fn wrong_frames_and_unfinished_films_are_errors() {
    let path = out("falsch.mp4");
    let movie = Movie::H264 { kbps: 1_000 };
    assert!(FrameWriter::create(&path, movie, (33, 20), RATE, 1).is_err());
    assert!(FrameWriter::create(&path, movie, SIZE, RATE, 0).is_err());
    assert!(!path.exists());
    let mut writer = FrameWriter::create(&path, movie, SIZE, RATE, 2).expect("create");
    assert!(FrameWriter::create(&path, movie, SIZE, RATE, 2).is_err(), "never onto another file");
    assert!(writer.frame(&[0; 12]).is_err());
    writer.frame(&picture(0, |_| 255)).expect("frame");
    assert!(writer.finish().is_err());
}

#[test]
fn a_wav_keeps_both_channels() {
    let path = out("ton.wav");
    let samples: Vec<f32> = (0..4_800).flat_map(|index| [(index as f32 * 0.05).sin() * 0.5, -0.25]).collect();
    std::fs::write(&path, stereo_wav(&samples, 48_000)).expect("write");
    let footage = l8engine_media::probe(&path).expect("probe");
    assert!(footage.has_audio && (footage.duration.seconds() - 0.1).abs() < 1e-6);
    let read = MediaPool::new().audio_samples(&footage, Tick(0), 4_800, 48_000);
    assert!(read.iter().zip(&samples).all(|(read, wanted)| (read - wanted).abs() < 1e-4));
}
