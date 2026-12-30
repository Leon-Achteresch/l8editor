use super::job::{CANCEL_EVENT, JOB_EVENT, Job, Patience, Stage};
use super::types::{JobKind, StageJob};
use crate::studio::Studio;
use crate::studio::lab::Lab;
use serde_json::{Value, json};
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub const GROUND: [u8; 3] = [216, 69, 46];
const SQUARE: u32 = 40;
const SOUND_RATE: usize = 48_000;

type Play = Arc<dyn Fn(Arc<Job>, StageJob) -> std::pin::Pin<Box<dyn Future<Output = ()> + Send>> + Send + Sync>;

pub struct Front {
    pub lab: Lab,
    pub jobs: Arc<Mutex<Vec<StageJob>>>,
    pub cancelled: Arc<Mutex<Vec<String>>>,
    play: Arc<Mutex<Play>>,
}

pub fn painted(job: &StageJob, index: u32, (width, height): (u32, u32)) -> Vec<u8> {
    let left = index * 3 % width.saturating_sub(SQUARE).max(1);
    let ground = if job.transparent { [0, 0, 0, 0] } else { [GROUND[0], GROUND[1], GROUND[2], 255] };
    let inside = |x: u32, y: u32| (left..left + SQUARE).contains(&x) && y < SQUARE;
    (0..height).flat_map(|y| (0..width).map(move |x| (x, y))).flat_map(|(x, y)| if inside(x, y) { [250, 250, 250, 255] } else { ground }).collect()
}

pub fn tone(seconds: f64) -> Vec<u8> {
    let count = (seconds * SOUND_RATE as f64).round() as usize;
    (0..count).flat_map(|at| [(at as f32 * 0.03).sin() * 0.4; 2]).flat_map(f32::to_le_bytes).collect()
}

pub fn title(name: &str) -> Value {
    json!({"name": name, "kind": "text", "box": [40.0, 40.0, 120.0, 40.0], "world": [0.0, 1.0, 0.0], "size": [1.0, 1.0, 1.0], "distance": 6.0, "visible": 1.0, "text": "Frisch"})
}

pub async fn deliver(job: Arc<Job>, spec: StageJob) {
    if spec.kind == JobKind::Render && spec.code.contains("stage.sound") {
        job.sound(&tone(spec.duration)).unwrap();
    }
    let size = if spec.kind == JobKind::Preview { (spec.width / 2, spec.height / 2) } else { (spec.width, spec.height) };
    let every = if spec.kind == JobKind::Preview { 1 } else { (spec.fps * 0.25).round() as u32 };
    for index in (0..spec.expected()).filter_map(|position| spec.index_at(position)) {
        if !job.frame(index, size, &painted(&spec, index, size)).await.unwrap() {
            return;
        }
        if index % every == 0 {
            job.layout(index, vec![title("Titel"), json!({"kaputt": true})]).unwrap();
        }
    }
    job.done(None, vec!["Farbe gesetzt".into()]);
}

impl Front {
    pub fn new() -> Self {
        Self::patient(Patience::default())
    }

    pub fn patient(patience: Patience) -> Self {
        let mut stage = Stage::default();
        stage.patience = patience;
        let stage = Arc::new(stage);
        let mut lab = Lab::new();
        lab.studio = Studio { stage: stage.clone(), ..Studio::default() };
        let play: Arc<Mutex<Play>> = Arc::new(Mutex::new(Arc::new(|job, spec| Box::pin(deliver(job, spec)))));
        let front = Self { lab, jobs: Arc::default(), cancelled: Arc::default(), play };
        let (weak, jobs, cancelled, play) = (Arc::downgrade(&stage), front.jobs.clone(), front.cancelled.clone(), front.play.clone());
        stage.connect(move |event, id| {
            match event {
                JOB_EVENT => {
                    let job = weak.upgrade().unwrap().job(id).expect("the job is known before the window hears of it");
                    let spec = job.fetch();
                    jobs.lock().unwrap().push(spec.clone());
                    tauri::async_runtime::spawn((play.lock().unwrap().clone())(job, spec));
                }
                CANCEL_EVENT => cancelled.lock().unwrap().push(id.to_string()),
                other => panic!("{other}"),
            }
            Ok(())
        });
        front.lab.comp("Film", 320, 180, 6.0);
        front
    }

    pub fn plays<F: Future<Output = ()> + Send + 'static>(&self, play: impl Fn(Arc<Job>, StageJob) -> F + Send + Sync + 'static) {
        *self.play.lock().unwrap() = Arc::new(move |job, spec| Box::pin(play(job, spec)));
    }

    pub fn scene(&self, action: &str, more: Value) -> Result<String, String> {
        let mut input = json!({"action": action, "scene": "Titel"});
        input.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        self.lab.tool("code_scene", input).map(|output| output.text)
    }

    pub fn last_job(&self) -> StageJob {
        self.jobs.lock().unwrap().last().unwrap().clone()
    }

    pub fn layers(&self) -> Vec<Value> {
        self.lab.call("comp.info", json!({}))["layers"].as_array().unwrap().clone()
    }

    pub fn files(&self) -> Vec<String> {
        let folder = self.lab.videos.path().join("Szenen/Titel");
        let mut names: Vec<String> = std::fs::read_dir(folder).into_iter().flatten().flatten().map(|entry| entry.file_name().to_string_lossy().into_owned()).collect();
        names.sort();
        names
    }

    pub fn sources(&self) -> Vec<String> {
        let paths = self.lab.engine.with(|backend| {
            let project = backend.session().unwrap().project.clone();
            let path = |item: &l8engine_engine::project::Item| if let l8engine_engine::project::ItemKind::Footage(footage) = &item.kind { Some(footage.path.clone()) } else { None };
            project.items.values().filter_map(path).collect::<Vec<_>>()
        });
        paths.unwrap().recv().unwrap()
    }

    pub fn wait_until(&self, what: &str, ready: impl Fn() -> bool) {
        for _ in 0..200 {
            if ready() {
                return;
            }
            std::thread::sleep(Duration::from_millis(25));
        }
        panic!("{what}");
    }
}
