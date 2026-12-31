use super::assets::{self, Assets, Medium};
use super::camera::{UsedCamera, tracked};
use super::judge::text_hints;
use super::perform::{Performed, perform};
use super::place::{Setting, place, probed, where_used};
use super::preview::{Sheet, indexes};
use super::render::{Film, check_room, folder_hint};
use super::scene::{Scene, name_of};
use super::store::{self, Moment, Place, Stored, Used, used};
use super::text::{hinted, printed, table};
use super::types::{JobKind, StageJob, StageObject};
use super::{drafts, fonts, guide};
use crate::ai::agent::ToolOutput;
use crate::ai::turn_log::TurnEvent;
use crate::studio::files::new_id;
use crate::studio::host::StudioHost;
use crate::studio::main_video::main_of;
use crate::studio::space::camera::StageCameraTrack;
use crate::studio::tools::input::{comp, number, one_of, seconds, text};
use crate::system_limits::free_disk;
use l8engine_engine::Session;
use l8engine_engine::project::ItemId;
use l8engine_engine::time::FrameRate;
use l8engine_export::stereo_wav;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::time::Instant;

const PREVIEW_SAMPLES: u32 = 16;
const FAST_SAMPLES: u32 = 8;
const FINE_SAMPLES: u32 = 32;
const MOST_RATE: f64 = 60.0;
const MOST_PIXELS: u64 = 4_096 * 2_304;
const HASH_CHARS: usize = 16;
const RENDERING: &str = "Szene wird gerechnet";
const PREVIEWING: &str = "Szene wird angesehen";
const INTERRUPTED: &str = "Die Szene wurde unterbrochen.";
const WAITING: &str = "Wartet auf eine andere Szene";
const NO_COMP: &str = "Es gibt noch keine Komposition für die Szene. Lege sie zuerst an: command_run mit comp.new, name, width, height, frameRate und duration.";
const NO_SOUND: &str = "Die Szene hat keinen Ton. Für only: \"sound\" braucht der Code stage.sound((audio) => { … }).";
const NOT_KEPT: &str = "Der letzte Stand ließ sich im Chat nicht merken, die Szene selbst ist eingesetzt.";
const ONLY_RENDER: &str = "Nur ansehen: Im Projekt hat sich nichts geändert. render setzt die Szene ein.";

pub const ACTIONS: [&str; 4] = ["guide", "preview", "read", "render"];

pub fn changes_project(input: &Value) -> bool {
    text(input, "action") == Some(ACTIONS[3])
}

struct Target {
    comp: ItemId,
    size: (u32, u32),
    rate: FrameRate,
    frames: u32,
    covers: bool,
}

struct Plan {
    scene: Scene,
    target: Target,
    media: Vec<Medium>,
    camera: Option<UsedCamera>,
    fonts: Vec<fonts::Font>,
    camera_hint: Option<&'static str>,
}

fn calmed(rate: FrameRate) -> FrameRate {
    let mut rate = rate;
    while rate.as_f64() > MOST_RATE {
        rate.den *= 2;
    }
    rate
}

fn target(session: &Session, scene: &Scene, wanted: &Value, known: &[ItemId]) -> Result<Target, String> {
    let given = wanted.get("comp").filter(|comp| !comp.is_null());
    let kept = scene.comp.map(ItemId).filter(|id| session.project.comp(*id).is_some());
    let id = match (given, kept) {
        (Some(_), _) => comp(session, wanted)?.0,
        (None, Some(kept)) => kept,
        (None, None) => main_of(&session.project, session.active_comp_id().ok_or(NO_COMP)?, known),
    };
    let stage = session.project.comp(id).ok_or(NO_COMP)?;
    let size = (scene.width.unwrap_or(stage.width).next_multiple_of(2), scene.height.unwrap_or(stage.height).next_multiple_of(2));
    if u64::from(size.0) * u64::from(size.1) > MOST_PIXELS {
        return Err(format!("{}×{} ist zu groß für eine Code-Szene, erlaubt sind bis 4096×2304. Gib width und height kleiner an und skaliere die Ebene.", size.0, size.1));
    }
    let rate = calmed(stage.frame_rate);
    let frames = (scene.duration * rate.as_f64()).round().max(1.0) as u32;
    let covers = !scene.transparent && size.0 >= stage.width && size.1 >= stage.height;
    Ok(Target { comp: id, size, rate, frames, covers })
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|_| INTERRUPTED.to_string())?
}

async fn plan(host: &StudioHost<'_>, input: &Value) -> Result<Plan, String> {
    let name = name_of(input)?;
    let found = host.read(move |session| Ok(used(&session.project, &name))).await?;
    let before = drafts::latest(&host.root, &host.turn.thread, &name_of(input)?, found.as_ref())?;
    let scene = Scene::merged(before, input)?;
    let (wanted, asked, known) = (scene.clone(), input.clone(), host.memory.known_videos());
    let (target, media) = host.read(move |session| Ok((target(session, &wanted, &asked, &known)?, assets::media(session, &wanted.media)?))).await?;
    let scene = Scene { comp: Some(target.comp.0), ..scene };
    drafts::keep(&host.root, &host.turn.thread, &scene, found.as_ref().and_then(Used::base))?;
    let families = scene.fonts.clone();
    let fonts = blocking(move || fonts::chosen(&families)).await?;
    let (camera, camera_hint) = match scene.camera.clone() {
        Some(wish) => {
            let before = drafts::camera(&host.root, &host.turn.thread, &scene.name, found.as_ref())?;
            let (camera, hint) = tracked(host, wish, target.rate, target.frames, before).await?;
            drafts::keep_camera(&host.root, &host.turn.thread, &scene.name, &camera)?;
            (Some(camera), hint)
        }
        None => (None, None),
    };
    Ok(Plan { scene, target, media, camera, fonts, camera_hint })
}

impl Plan {
    fn seconds(&self) -> f64 {
        f64::from(self.target.frames) / self.target.rate.as_f64()
    }

    fn job(&self, kind: JobKind, samples: u32, indexes: Option<Vec<u32>>) -> Result<(StageJob, Assets), String> {
        let fonts = self.fonts.iter().map(|font| Ok((font.family.clone(), font.weight, font.bytes()?))).collect::<Result<Vec<_>, String>>()?;
        let (assets, media, fonts) = Assets::new(&self.media, fonts)?;
        let (width, height) = self.target.size;
        let job = StageJob {
            id: new_id()?,
            kind,
            code: self.scene.code.clone(),
            width,
            height,
            fps: self.target.rate.as_f64(),
            duration: self.seconds(),
            transparent: self.scene.transparent,
            samples,
            indexes,
            media,
            fonts,
            camera: self.track(),
        };
        Ok((job, assets))
    }

    fn track(&self) -> Option<StageCameraTrack> {
        self.camera.as_ref().map(|camera| camera.track(self.target.frames as usize))
    }

    fn head(&self) -> String {
        let (width, height) = self.target.size;
        let clear = if self.scene.transparent { ", durchsichtig" } else { "" };
        format!("„{}“, {width}×{height}, {} s, {} B/s{clear}", self.scene.name, seconds(self.seconds()), seconds(self.target.rate.as_f64()))
    }

    fn font_hints(&self) -> Vec<String> {
        let other = self.fonts.iter().filter(|font| !self.scene.fonts.is_empty() && font.found.abs_diff(font.weight) >= 100);
        other.map(|font| format!("{} gibt es nicht im Gewicht {}, genommen wurde {}.", font.family, font.weight, font.found)).collect()
    }

    fn hash(&self, samples: u32, only_sound: bool) -> String {
        let Scene { code, transparent, .. } = &self.scene;
        let media: Vec<_> = self.media.iter().map(Medium::identity).collect();
        let fonts: Vec<_> = self.fonts.iter().map(|font| (&font.family, font.weight, font.found)).collect();
        let rate = (self.target.rate.num, self.target.rate.den);
        let facts = json!([env!("CARGO_PKG_VERSION"), code, transparent, self.target.size, rate, self.target.frames, samples, only_sound, media, fonts, self.track()]);
        Sha256::digest(facts.to_string().as_bytes()).iter().map(|byte| format!("{byte:02x}")).collect::<String>()[..HASH_CHARS].to_string()
    }
}

fn moments(spec_fps: f64, layouts: impl IntoIterator<Item = (u32, Vec<StageObject>)>) -> Vec<Moment> {
    layouts.into_iter().map(|(index, objects)| Moment { time: f64::from(index) / spec_fps, objects }).collect()
}

fn pictures(moments: &[Moment]) -> Vec<(f64, &Vec<StageObject>)> {
    moments.iter().map(|moment| (moment.time, &moment.objects)).collect()
}

async fn preview(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let plan = plan(host, input).await?;
    let (target, fps) = (&plan.target, plan.target.rate.as_f64());
    let wanted = indexes(input, target.frames, fps)?;
    let times: Vec<f64> = wanted.iter().map(|index| f64::from(*index) / fps).collect();
    let sheet = Sheet::new(wanted.len(), target.size, fps, plan.scene.transparent);
    let (job, assets) = plan.job(JobKind::Preview, PREVIEW_SAMPLES, Some(wanted))?;
    let Performed { made, log, gathered } = perform(host, job, assets, PREVIEWING, sheet).await?;
    let seen = moments(fps, gathered.layouts);
    let mut hints = made.hints;
    if target.covers {
        hints.extend(text_hints(target.size, pictures(&seen).into_iter()));
    }
    hints.extend(plan.font_hints());
    hints.extend(plan.camera_hint.map(str::to_string));
    let across = crate::reference::sheet::columns(times.len(), target.size);
    let rows: Vec<String> = times.chunks(across).map(|row| row.iter().map(|time| seconds(*time)).collect::<Vec<_>>().join(" | ")).collect();
    let text = format!("{}. {ONLY_RENDER} Zeiten in s, zeilenweise:\n{}{}{}{}", plan.head(), rows.join("\n"), hinted(&hints), printed(&log), table(target.size, &pictures(&seen)));
    Ok(ToolOutput { text, image: Some(made.png) })
}

struct Written {
    film: Option<PathBuf>,
    sound: Option<PathBuf>,
    hints: Vec<String>,
    log: Vec<String>,
    draft: Option<store::Draft>,
}

fn already(files: &Place, transparent: bool, only_sound: bool) -> Option<Written> {
    let (film, sound) = (files.film(transparent), files.sound());
    let stored = store::read(&film)?;
    let lead = if only_sound { &sound } else { &film };
    lead.is_file().then(|| Written { film: (!only_sound).then_some(film), sound: sound.is_file().then_some(sound), hints: stored.hints, log: Vec::new(), draft: None })
}

async fn write(host: &StudioHost<'_>, plan: &Plan, files: &Place, samples: u32, only_sound: bool) -> Result<Written, String> {
    let (film, transparent) = (files.film(plan.scene.transparent), plan.scene.transparent);
    let (size, rate, frames) = (plan.target.size, plan.target.rate, plan.target.frames);
    let (job, assets) = plan.job(JobKind::Render, samples, only_sound.then(Vec::new))?;
    let sink = Film::create(files.open()?, (!only_sound).then_some(film.as_path()), transparent, size, rate, frames)?;
    let Performed { made, log, gathered } = perform(host, job, assets, RENDERING, sink).await?;
    if only_sound && gathered.sound.is_none() {
        return Err(NO_SOUND.into());
    }
    let layout = moments(rate.as_f64(), gathered.layouts);
    let mut hints = made.hints;
    if plan.target.covers {
        hints.extend(text_hints(size, pictures(&layout).into_iter()));
    }
    hints.extend(plan.font_hints());
    let stored = Stored { scene: plan.scene.clone(), width: size.0, height: size.1, fps: rate.as_f64(), seconds: plan.seconds(), layout, hints: hints.clone(), camera: plan.camera.clone() };
    let (sound, notes, mut draft) = (files.sound(), files.notes(), made.draft);
    let has_sound = gathered.sound.is_some();
    let place = sound.clone();
    let draft = blocking(move || {
        if let Some(samples) = &gathered.sound {
            draft.write(&place, &stereo_wav(samples, super::job::SOUND_RATE))?;
        }
        draft.write(&notes, &serde_json::to_vec(&stored).map_err(|error| error.to_string())?)?;
        draft.publish()?;
        Ok(draft)
    })
    .await?;
    Ok(Written { film: (!only_sound).then_some(film), sound: has_sound.then_some(sound), hints, log, draft: Some(draft) })
}

async fn render(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let samples = if one_of(input, "quality", &["fein", "schnell"])? == "fein" { FINE_SAMPLES } else { FAST_SAMPLES };
    let only_sound = match text(input, "only") {
        None => false,
        Some("sound") => true,
        Some(other) => return Err(format!("only: {other} geht nicht. Möglich ist nur sound.")),
    };
    let start = number(input, "start");
    if start.is_some_and(|start| start < 0.0) {
        return Err("start muss 0 oder größer sein.".into());
    }
    let begun = Instant::now();
    let folder = host.project_folder().await?;
    let plan = plan(host, input).await?;
    let files = Place::new(&folder, &plan.scene.name, plan.hash(samples, only_sound));
    let Written { film, sound, mut hints, log, draft } = match already(&files, plan.scene.transparent, only_sound) {
        Some(known) => known,
        None => {
            let frames = if only_sound { 0 } else { plan.target.frames };
            check_room(free_disk(&folder), plan.target.size, frames, plan.scene.transparent)?;
            write(host, &plan, &files, samples, only_sound).await?
        }
    };
    let reused = draft.is_none();
    let (transparent, silent) = (plan.scene.transparent, sound.is_none());
    let (film, sound) = blocking(move || Ok((film.map(|film| probed(&film, transparent)).transpose()?, sound.map(|sound| probed(&sound, false)).transpose()?))).await?;
    let setting = Setting { name: plan.scene.name.clone(), comp: plan.target.comp, start, film, sound, covers: plan.target.covers };
    let name = plan.scene.name.clone();
    host.read(|_| Ok(())).await?;
    let (spots, more, base) = host.change(move |backend| {
        let (spots, hints) = place(backend, setting)?;
        if let Some(draft) = draft {
            draft.keep();
        }
        let base = backend.session().and_then(|session| used(&session.project, &name)).and_then(|used| used.base());
        Ok((spots, hints, base))
    })
    .await?;
    hints.extend(more);
    hints.extend(plan.camera_hint.map(str::to_string));
    if drafts::keep(&host.root, &host.turn.thread, &plan.scene, base).is_err() {
        hints.push(NOT_KEPT.into());
    }
    hints.extend(blocking(move || Ok(folder_hint(store::bytes_in(&folder)))).await?);
    let time = if reused { "unverändert, schon gerechnet".to_string() } else { format!("gerechnet in {} s", seconds(begun.elapsed().as_secs_f64())) };
    let tone = match (only_sound, silent) {
        (true, _) => ", nur Ton",
        (false, true) => ", ohne Ton",
        (false, false) => ", mit Ton",
    };
    Ok(format!("{}{tone}, {time}. Eingesetzt: {spots}.{}{}", plan.head(), hinted(&hints), printed(&log)).into())
}

async fn read(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let Some(name) = text(input, "scene").map(str::to_string) else {
        let mut names = host.read(|session| Ok(store::names(&session.project))).await?;
        names.extend(drafts::names(&host.root, &host.turn.thread));
        names.sort();
        names.dedup_by(|a, b| super::scene::same_scene(a, b));
        return Ok(if names.is_empty() { "In diesem Projekt gibt es noch keine Code-Szene.".to_string() } else { format!("Code-Szenen: {}.", names.join(", ")) }.into());
    };
    let wanted = name.clone();
    let (found, spots) = host.read(move |session| {
        let found = used(&session.project, &wanted);
        let spots = found.as_ref().map(|found| where_used(&session.project, found)).unwrap_or_default();
        Ok((found, spots))
    })
    .await?;
    let scene = drafts::latest(&host.root, &host.turn.thread, &name, found.as_ref())?.ok_or_else(|| format!("Die Szene „{name}“ gibt es nicht. read ohne scene nennt alle."))?;
    let mut settings = json!(scene);
    if let Some(settings) = settings.as_object_mut() {
        settings.remove("code");
        settings.retain(|_, value| !value.is_null());
    }
    let place = if spots.is_empty() { "Noch nicht eingesetzt.".to_string() } else { format!("Eingesetzt: {spots}.") };
    Ok(format!("{settings}\n{place}\nCode:\n{}", scene.code).into())
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let action = one_of(input, "action", &ACTIONS)?;
    if action == ACTIONS[0] {
        return guide::read(input).map(ToolOutput::from);
    }
    let gate = &host.studio.stage.gate;
    let _alone = match gate.try_lock() {
        Ok(alone) => alone,
        Err(_) => {
            (host.report)(TurnEvent::Progress { text: WAITING.to_string(), share: 0.0 });
            gate.lock().await
        }
    };
    match action {
        "preview" => preview(host, input).await,
        "read" => read(host, input).await,
        _ => render(host, input).await,
    }
}

#[cfg(test)]
#[path = "tool_tests.rs"]
mod tests;
