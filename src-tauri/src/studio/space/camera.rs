use super::camera_ground::{self, Frame};
use crate::reference::film::Film;
use crate::reference::footage::{Clip, fit};
use crate::studio::tools::input::{footage, item, seconds};
use l8engine_engine::Session;
use l8engine_engine::project::FootageKind;
use l8engine_engine::track::camtrack::linalg::{M3, V3, add, mt, scale, slerp, sub};
use l8engine_engine::track::camtrack::{AnalyzeOpts, CameraSolve, CameraTracks, SolveMethod, SolveSettings, SolvedFrame, TrackAnalyzer, solve};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::SystemTime;

const SIDE: u32 = 720;
const MOST_FRAMES: usize = 600;
const FEWEST_FRAMES: usize = 12;
const KEPT: usize = 4;
const FEWEST_SHARED: usize = 12;
const TRACKING_SHARE: f64 = 0.8;
const STILL_MOVE: f64 = 0.35;
const STILL_FOV: f64 = 35.0;
const SLACK: f64 = 1e-6;
const ONLY_VIDEOS: &str = "track geht nur bei Videos mit bewegter Kamera.";
const FILE_GONE: &str = "Die Datei dieses Mediums fehlt. Nur der Nutzer kann sie neu verknüpfen.";
const STOPPED: &str = "Das Lösen der Kamera wurde unterbrochen.";

static SOLVED: Mutex<Vec<(Source, Arc<SolvedCamera>)>> = Mutex::new(Vec::new());

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct StageGround {
    pub origin: V3,
    pub normal: V3,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct StageCameraTrack {
    pub fov: Vec<f64>,
    pub position: Vec<V3>,
    pub quaternion: Vec<[f64; 4]>,
    pub ground: Option<StageGround>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Movement {
    Still,
    Turning,
    Travelling,
}

#[derive(Clone, Copy, Debug)]
pub struct Pose {
    pub position: V3,
    pub turn: M3,
    pub focal: f64,
}

#[derive(Clone, Debug)]
pub struct SolvedCamera {
    pub from: f64,
    pub step: f64,
    pub size: [f64; 2],
    pub poses: Vec<Pose>,
    pub points: Vec<V3>,
    pub ground: Option<StageGround>,
    pub movement: Movement,
    pub error: f64,
    pub solved: f64,
}

#[derive(Clone, Debug, PartialEq)]
struct Source {
    path: PathBuf,
    changed: Option<SystemTime>,
    bytes: u64,
}

pub struct CameraJob {
    pub name: String,
    source: Source,
    from: f64,
    to: f64,
}

pub struct Watch<'a> {
    pub cancel: &'a Arc<AtomicBool>,
    pub progress: &'a dyn Fn(f64),
}

impl Pose {
    pub fn fov(&self, size: [f64; 2]) -> f64 {
        2.0 * (size[1] * 0.5 / self.focal.max(SLACK)).atan().to_degrees()
    }

    fn between(&self, next: &Self, share: f64) -> Self {
        Self {
            position: add(self.position, scale(sub(next.position, self.position), share)),
            turn: slerp(&self.turn, &next.turn, share),
            focal: self.focal + (next.focal - self.focal) * share,
        }
    }
}

pub fn quaternion(turn: &M3) -> [f64; 4] {
    let trace = turn[0][0] + turn[1][1] + turn[2][2];
    if trace > 0.0 {
        let s = 2.0 * (trace + 1.0).sqrt();
        return [(turn[2][1] - turn[1][2]) / s, (turn[0][2] - turn[2][0]) / s, (turn[1][0] - turn[0][1]) / s, s / 4.0];
    }
    let first = (0..3).max_by(|a, b| turn[*a][*a].total_cmp(&turn[*b][*b])).unwrap_or(0);
    let (second, third) = ((first + 1) % 3, (first + 2) % 3);
    let s = 2.0 * (1.0 + turn[first][first] - turn[second][second] - turn[third][third]).max(SLACK).sqrt();
    let mut out = [0.0; 4];
    out[first] = s / 4.0;
    out[second] = (turn[second][first] + turn[first][second]) / s;
    out[third] = (turn[third][first] + turn[first][third]) / s;
    out[3] = (turn[third][second] - turn[second][third]) / s;
    out
}

impl SolvedCamera {
    pub fn to(&self) -> f64 {
        self.from + self.step * self.poses.len().saturating_sub(1) as f64
    }

    pub fn pose_at(&self, time: f64) -> Pose {
        let last = self.poses.len() - 1;
        let place = ((time - self.from) / self.step).clamp(0.0, last as f64);
        let first = place.floor() as usize;
        self.poses[first].between(&self.poses[(first + 1).min(last)], place - first as f64)
    }

    pub fn track(&self, from: f64, fps: f64, frames: usize) -> StageCameraTrack {
        let poses: Vec<Pose> = (0..frames).map(|frame| self.pose_at(from + frame as f64 / fps)).collect();
        let mut turns: Vec<[f64; 4]> = poses.iter().map(|pose| quaternion(&pose.turn)).collect();
        for index in 1..turns.len() {
            let same: f64 = (0..4).map(|axis| turns[index][axis] * turns[index - 1][axis]).sum();
            if same < 0.0 {
                turns[index] = turns[index].map(|value| -value);
            }
        }
        StageCameraTrack {
            fov: poses.iter().map(|pose| pose.fov(self.size)).collect(),
            position: poses.iter().map(|pose| pose.position).collect(),
            quaternion: turns,
            ground: self.ground.clone(),
        }
    }

    fn covers(&self, from: f64, to: f64) -> bool {
        self.from <= from + self.step && self.to() >= to - self.step
    }
}

impl CameraJob {
    pub fn new(session: &Session, wanted: &Value, from: f64, to: Option<f64>) -> Result<Self, String> {
        let item = item(session, wanted)?;
        let footage = footage(item).filter(|footage| footage.kind == FootageKind::Video && footage.has_video).ok_or(ONLY_VIDEOS)?;
        let path = session.stored_path(&footage.path).map_err(|_| FILE_GONE)?;
        let facts = std::fs::metadata(&path).map_err(|_| FILE_GONE)?;
        let length = footage.duration.seconds();
        if !from.is_finite() || from < 0.0 || from >= length {
            return Err(format!("{} s liegt außerhalb. „{}“ ist {} s lang.", seconds(from), item.name, seconds(length)));
        }
        let to = to.unwrap_or(length).clamp(from, length);
        Ok(Self { name: item.name.clone(), source: Source { path, changed: facts.modified().ok(), bytes: facts.len() }, from, to })
    }

    pub fn film(&self) -> Result<Clip, String> {
        Clip::open(&self.source.path)
    }

    fn known(&self) -> Option<Arc<SolvedCamera>> {
        let solved = SOLVED.lock().unwrap_or_else(PoisonError::into_inner);
        solved.iter().find(|(source, camera)| *source == self.source && camera.covers(self.from, self.to)).map(|(_, camera)| camera.clone())
    }

    pub fn run(&self, watch: &Watch) -> Result<Arc<SolvedCamera>, String> {
        if let Some(known) = self.known() {
            return Ok(known);
        }
        let camera = Arc::new(solve_film(&self.film()?, self.from, self.to, watch)?);
        let mut solved = SOLVED.lock().unwrap_or_else(PoisonError::into_inner);
        solved.insert(0, (self.source.clone(), camera.clone()));
        solved.truncate(KEPT);
        Ok(camera)
    }
}

pub fn solved_track(session: &Session, item: &Value, from: f64, fps: f64, frames: usize) -> Result<impl FnOnce(&Arc<AtomicBool>) -> Result<StageCameraTrack, String> + Send + 'static + use<>, String> {
    let to = from + frames.saturating_sub(1) as f64 / fps;
    let job = CameraJob::new(session, item, from, Some(to))?;
    Ok(move |cancel: &Arc<AtomicBool>| Ok(job.run(&Watch { cancel, progress: &|_| {} })?.track(from, fps, frames)))
}

#[cfg(test)]
pub fn forget_solved() {
    SOLVED.lock().unwrap_or_else(PoisonError::into_inner).clear();
}

fn follow(film: &impl Film, from: f64, step: f64, count: usize, watch: &Watch) -> Result<CameraTracks, String> {
    let (width, height) = fit(film.size(), SIDE);
    let mut analyzer = TrackAnalyzer::new([f64::from(width), f64::from(height)], AnalyzeOpts::default());
    for index in 0..count {
        let frame = film.frame(from + index as f64 * step, SIDE, watch.cancel)?;
        analyzer.push(&l8engine_engine::track::Frame::new(&frame));
        (watch.progress)(TRACKING_SHARE * (index + 1) as f64 / count as f64);
    }
    Ok(analyzer.finish(from, step))
}

fn first_break(tracks: &CameraTracks) -> Option<u32> {
    let mut shared = vec![0_usize; tracks.frames as usize];
    for track in &tracks.tracks {
        for frame in track.start + 1..track.start + track.pts.len() as u32 {
            shared[frame as usize] += 1;
        }
    }
    shared.iter().skip(1).position(|count| *count < FEWEST_SHARED).map(|index| index as u32 + 1)
}

fn farthest_move(tracks: &CameraTracks) -> f64 {
    let mut moves: Vec<f64> = tracks.tracks.iter().filter(|track| track.pts.len() >= FEWEST_FRAMES).filter_map(|track| {
        let start = track.pts.first()?;
        track.pts.iter().map(|point| f64::from(point[0] - start[0]).hypot(f64::from(point[1] - start[1]))).reduce(f64::max)
    }).collect();
    moves.sort_by(f64::total_cmp);
    moves.get(moves.len() * 3 / 4).copied().unwrap_or(f64::INFINITY)
}

fn still(tracks: &CameraTracks, count: usize) -> SolvedCamera {
    let focal = tracks.size[1] * 0.5 / (STILL_FOV.to_radians() * 0.5).tan();
    let pose = Pose { position: [0.0, 0.0, camera_ground::DISTANCE], turn: l8engine_engine::track::camtrack::linalg::I3, focal };
    SolvedCamera { from: tracks.start, step: tracks.frame_duration, size: tracks.size, poses: vec![pose; count], points: Vec::new(), ground: None, movement: Movement::Still, error: 0.0, solved: 1.0 }
}

fn filled(frames: &[SolvedFrame]) -> Vec<SolvedFrame> {
    let known: Vec<usize> = (0..frames.len()).filter(|index| frames[*index].solved).collect();
    let nearest = |index: usize| known.iter().min_by_key(|known| known.abs_diff(index)).map_or(frames[index], |known| frames[*known]);
    frames.iter().enumerate().map(|(index, frame)| if frame.solved { *frame } else { nearest(index) }).collect()
}

fn placed(solve: &CameraSolve) -> Result<SolvedCamera, String> {
    let frames = filled(&solve.frames);
    let tripod = solve.method_used == SolveMethod::TripodPan;
    let world = Frame::of(solve, &frames, tripod);
    let poses = frames
        .iter()
        .map(|frame| {
            let axes = mt(&frame.r());
            let axes: M3 = axes.map(|[right, down, forward]| [right, -down, -forward]);
            Pose { position: world.point(frame.center), turn: world.turned(&axes), focal: frame.focal }
        })
        .collect();
    Ok(SolvedCamera {
        from: solve.start,
        step: solve.frame_duration,
        size: solve.size,
        poses,
        points: if tripod { Vec::new() } else { solve.points.iter().map(|point| world.point(point.pos)).collect() },
        ground: world.has_ground.then_some(StageGround { origin: [0.0; 3], normal: [0.0, 1.0, 0.0] }),
        movement: if tripod { Movement::Turning } else { Movement::Travelling },
        error: solve.average_error,
        solved: solve.frames.iter().filter(|frame| frame.solved).count() as f64 / solve.frames.len().max(1) as f64,
    })
}

pub fn solve_film(film: &impl Film, from: f64, to: f64, watch: &Watch) -> Result<SolvedCamera, String> {
    let last = (film.duration() - 1.0 / film.frame_rate().max(1.0)).max(0.0);
    let length = (to.min(last) - from).max(0.0);
    let rate = film.sample_rate().min((MOST_FRAMES - 1) as f64 / length.max(SLACK));
    let count = (length * rate).round() as usize + 1;
    if count < FEWEST_FRAMES {
        return Err(format!("Zu kurz zum Lösen der Kamera: mindestens {} s.", seconds(FEWEST_FRAMES as f64 / rate)));
    }
    let tracks = follow(film, from, 1.0 / rate, count, watch)?;
    if let Some(frame) = first_break(&tracks) {
        let at = from + f64::from(frame) / rate;
        return Err(format!("Bei {} s reißt die Verfolgung ab, meist wegen eines Schnitts, starker Unschärfe oder glatter Flächen. Mit times einen Bereich davor oder danach angeben.", seconds(at)));
    }
    if farthest_move(&tracks) < STILL_MOVE {
        return Ok(still(&tracks, count));
    }
    let solution = solve(&tracks, &SolveSettings::default(), Some(watch.cancel.as_ref()));
    if watch.cancel.load(Ordering::Relaxed) {
        return Err(STOPPED.into());
    }
    let solution = solution.map_err(|_| "Die Kamera ließ sich nicht lösen. Es braucht eine Fahrt mit sichtbaren festen Einzelheiten.".to_string())?;
    (watch.progress)(1.0);
    if solution.first_solved().is_none() {
        return Err("Die Kamera ließ sich nicht lösen. Es braucht eine Fahrt mit sichtbaren festen Einzelheiten.".into());
    }
    placed(&solution)
}

#[cfg(test)]
#[path = "camera_tests.rs"]
mod tests;
