use super::speech_mix::Spoken;
use super::{CommandSpec, bad, comp_id};
use crate::{Result, Session, query};
use l8engine_project::{ItemId, ItemKind, LayerSource, Project};
use serde_json::Value;
use std::collections::BTreeSet;

const CMD: &str = "speech.transcribe";
const MAX_HOURS: f64 = 3.0;

fn heard(project: &Project, id: ItemId, found: &mut BTreeSet<ItemId>) {
    if !found.insert(id) {
        return;
    }
    let layers = project.comp(id).into_iter().flat_map(|comp| comp.layers.iter());
    for layer in layers.filter(|layer| l8engine_render::audio::audible(project, layer)) {
        if let LayerSource::Footage { item } | LayerSource::Comp { item } = layer.source {
            heard(project, item, found);
        }
    }
}

fn check_media(s: &Session, id: ItemId) -> Result<()> {
    let mut found = BTreeSet::new();
    heard(&s.project, id, &mut found);
    let gone: Vec<&str> = super::relink_moved::missing_items(s, Some(&found)).iter().filter_map(|(id, _)| s.project.item(*id)).map(|item| item.name.as_str()).collect();
    if gone.is_empty() { Ok(()) } else { Err(bad(CMD, format!("missing media: {}", gone.join(", ")))) }
}

fn target(s: &Session, p: &Value) -> Result<(Spoken, f64, String)> {
    let named = p.get("item").filter(|item| !item.is_null());
    let id = match named {
        Some(item) => item.as_u64().map(ItemId).ok_or_else(|| bad(CMD, "item: the id of a media item or composition"))?,
        None => comp_id(s, p)?,
    };
    let item = s.project.item(id).ok_or_else(|| bad(CMD, format!("there is no item {}", id.0)))?;
    let name = item.name.clone();
    check_media(s, id)?;
    match &item.kind {
        ItemKind::Footage(media) if media.has_audio => Ok((Spoken::Item(id, Box::new(media.clone())), media.duration.seconds(), name)),
        ItemKind::Footage(_) => Err(bad(CMD, "the media has no sound")),
        _ => {
            let comp = s.project.comp(id).ok_or_else(|| bad(CMD, "only media with sound and compositions can be transcribed"))?;
            if !l8engine_render::audio::comp_has_audio(&s.project, id) {
                return Err(bad(CMD, "the composition has no audio"));
            }
            Ok((Spoken::Comp(id), comp.duration.seconds(), name))
        }
    }
}

#[cfg(target_arch = "wasm32")]
fn transcribe(s: &mut Session, p: &Value) -> Result<Value> {
    target(s, p)?;
    Err(bad(CMD, "speech recognition is available in the desktop app"))
}

#[cfg(not(target_arch = "wasm32"))]
use native::transcribe;

#[cfg(not(target_arch = "wasm32"))]
mod native {
    use super::super::speech_mix::Mix;
    use super::super::{b_p, str_p};
    use super::{CMD, MAX_HOURS, bad, target};
    use crate::config::{FileOps, StdFiles};
    use crate::jobs::{Apply, TaskCtl};
    use crate::render_queue::CANCELLED;
    use crate::{EngineError, Result, Session};
    use l8engine_segment::{ModelInfo, Task, companions, models, sha256};
    use l8engine_speech::{Error, Generation, Transcript, Whisper};
    use serde_json::{Value, json};
    use std::path::{Path, PathBuf};
    use std::sync::{Mutex, MutexGuard, TryLockError};
    use std::time::Duration;

    const CACHE_VERSION: &str = "1";
    const QUEUE_POLL: Duration = Duration::from_millis(100);
    const MIX_PART: f64 = 0.05;
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

    type Done<T> = std::result::Result<T, String>;

    fn missing_model(s: &Session) -> EngineError {
        let offers = models(Task::Speech).map(|m| format!("speech.model.download {{\"id\": \"{}\"}} ({})", m.id, crate::models::megabytes(m)));
        let folder = if s.models_dir().is_none() { "; there is no settings folder to install into" } else { "" };
        EngineError::Other(format!("{CMD}: no speech model is installed. Download one first with {}{folder}", offers.collect::<Vec<_>>().join(" or ")))
    }

    fn generation(model: &ModelInfo, weights: &Path) -> Done<(Vec<u8>, Generation)> {
        let [vocabulary, settings] = companions(model.id) else { return Err(format!("{} is not a speech model", model.name)) };
        let read = |name: &str| std::fs::read(weights.with_file_name(name)).map_err(|e| format!("cannot read {name}: {e}"));
        let parsed = Generation::parse(&read(settings.file_name)?).map_err(|e| e.to_string())?;
        Ok((read(vocabulary.file_name)?, parsed))
    }

    pub(super) fn cache_key(pcm: &[i16], model: &str, language: Option<&str>) -> String {
        let bytes: Vec<u8> = pcm.iter().flat_map(|s| s.to_le_bytes()).collect();
        let sound = sha256::hex(&bytes);
        sha256::hex(format!("{CACHE_VERSION}\n{sound}\n{model}\n{}", language.unwrap_or("auto")).as_bytes())
    }

    fn wait_for_turn(ctl: &TaskCtl) -> Done<MutexGuard<'static, ()>> {
        loop {
            match ONE_AT_A_TIME.try_lock() {
                Ok(guard) => return Ok(guard),
                Err(TryLockError::Poisoned(broken)) => return Ok(broken.into_inner()),
                Err(TryLockError::WouldBlock) if ctl.cancelled() => return Err(CANCELLED.into()),
                Err(TryLockError::WouldBlock) => std::thread::sleep(QUEUE_POLL),
            }
        }
    }

    struct Job {
        mix: Mix,
        model: &'static ModelInfo,
        weights: PathBuf,
        vocabulary: Vec<u8>,
        generation: Generation,
        language: Option<String>,
        cache: Option<PathBuf>,
    }

    impl Job {
        fn run(self, ctl: &TaskCtl) -> Done<Transcript> {
            let total = (self.mix.samples as f64 / 16.0).round() as u64;
            let report = |part: f64| ctl.progress((part * total as f64) as u64, total.max(1));
            ctl.message("Waiting for another transcription");
            let _turn = wait_for_turn(ctl)?;
            ctl.message("Reading the sound");
            let mut pcm: Vec<i16> = Vec::with_capacity(self.mix.samples);
            let whole = self.mix.read(|chunk| {
                pcm.extend(chunk);
                report(MIX_PART * pcm.len() as f64 / self.mix.samples as f64)
            });
            if !whole {
                return Err(CANCELLED.into());
            }
            let file = self.cache.map(|folder| folder.join(format!("{}.json", cache_key(&pcm, self.model.id, self.language.as_deref()))));
            let known = file.as_ref().and_then(|file| serde_json::from_slice::<Transcript>(&std::fs::read(file).ok()?).ok());
            if let Some(known) = known {
                return Ok(known);
            }
            ctl.message(format!("Loading {}", self.model.name));
            let text = |e: Error| if e == Error::Cancelled { CANCELLED.to_string() } else { e.to_string() };
            let whisper = Whisper::load(&self.weights, &self.vocabulary, self.generation).map_err(text)?;
            ctl.message("Transcribing");
            let length = pcm.len() as f64 / f64::from(l8engine_speech::RATE);
            let heard = whisper
                .transcribe(&pcm, self.language.as_deref(), &|at| report(MIX_PART + (1.0 - MIX_PART) * at / length.max(f64::MIN_POSITIVE)))
                .map_err(text)?;
            if let Some(file) = file
                && let Err(e) = StdFiles.write(&file, &serde_json::to_vec(&heard).map_err(|e| e.to_string())?)
            {
                log::warn!("{}: {e}", file.display());
            }
            Ok(heard)
        }
    }

    pub(super) fn transcribe(s: &mut Session, p: &Value) -> Result<Value> {
        let (spoken, seconds, name) = target(s, p)?;
        if seconds > MAX_HOURS * 3600.0 {
            return Err(bad(CMD, format!("the recording is longer than {MAX_HOURS} hours")));
        }
        let (model, weights) = s.speech_model().ok_or_else(|| missing_model(s))?;
        let (vocabulary, generation) = generation(model, &weights).map_err(|e| bad(CMD, e))?;
        let language = str_p(p, "language").map(|l| l.trim().to_ascii_lowercase()).filter(|l| !l.is_empty() && l != "auto");
        let language = language.map(|l| l.split(['-', '_']).next().unwrap_or_default().to_string());
        if let Some(code) = language.as_deref().filter(|code| generation.language(code).is_none()) {
            return Err(bad(CMD, format!("language: a code such as de or en, not `{code}`")));
        }
        let cache = s.media_cache_folder().filter(|_| s.prefs.disk.disk_cache_enabled).map(|folder| folder.join("Transcripts"));
        let job = Job { mix: Mix::new(s, spoken, seconds), model, weights, vocabulary, generation, language, cache };
        s.spawn_task("transcribe", format!("Transcribing: {name}"), b_p(p, "wait").unwrap_or(false), move |ctl| {
            let heard = job.run(ctl)?;
            let mut result = serde_json::to_value(heard).map_err(|e| e.to_string())?;
            result["model"] = json!(model.id);
            let apply: Apply = Box::new(move |_| Ok(result));
            Ok(apply)
        })
    }
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!(
        "speech.transcribe",
        "Transcribe Speech",
        "{item? (media or composition) | comp? (default the active one), language?: de|en|… (default: detected), wait?: bool} → {language, duration, model, segments: [{start, end, text, words: [{start, end, text}]}]} in seconds of the item or composition; runs on this computer, needs a model from speech.model.download",
        transcribe
    )]
}

#[cfg(test)]
#[cfg(not(target_arch = "wasm32"))]
mod tests;
