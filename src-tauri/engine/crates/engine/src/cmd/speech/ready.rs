use crate::Session;
use crate::render_queue::CANCELLED;
use crate::sysinfo;
use l8engine_segment::companions;
use l8engine_speech::{Error, Generation, Transcript, Whisper};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, TryLockError};
use std::time::{Duration, Instant};

type Done<T> = Result<T, String>;

const GIB: u64 = 1 << 30;
const FREE_TO_PREPARE: u64 = 3 * GIB;
const FREE_TO_KEEP: u64 = 3 * GIB / 2;
const KEPT: Duration = Duration::from_secs(3 * 60);
const WHILE_SPEAKING: Duration = Duration::from_secs(5 * 60 + 30);
const TURN_POLL: Duration = Duration::from_millis(20);

static LOADED: Mutex<Slot<Whisper>> = Mutex::new(Slot(None));

struct Loaded<T> {
    weights: PathBuf,
    model: T,
    until: Instant,
}

struct Slot<T>(Option<Loaded<T>>);

impl<T> Slot<T> {
    fn has(&self, weights: &Path) -> bool {
        self.0.as_ref().is_some_and(|loaded| loaded.weights == weights)
    }

    fn may_load(&self, weights: &Path, free: Option<u64>) -> bool {
        self.has(weights) || free.is_some_and(|free| free >= FREE_TO_PREPARE)
    }

    fn get<E>(&mut self, weights: PathBuf, load: impl FnOnce(&Path) -> Result<T, E>) -> Result<&T, E> {
        if !self.has(&weights) {
            self.0 = None;
        }
        let loaded = match self.0.take() {
            Some(loaded) => loaded,
            None => Loaded { model: load(&weights)?, weights, until: Instant::now() + KEPT },
        };
        Ok(&self.0.insert(loaded).model)
    }

    fn keep(&mut self, until: Instant, free: Option<u64>) {
        if free.is_none_or(|free| free < FREE_TO_KEEP) {
            self.0 = None;
        }
        if let Some(loaded) = self.0.as_mut() {
            loaded.until = until;
        }
    }

    fn release(&mut self, now: Instant, needed: bool, free: Option<u64>) {
        let over = self.0.as_ref().is_some_and(|loaded| now >= loaded.until);
        if needed || over || free.is_some_and(|free| free < FREE_TO_KEEP) {
            self.0 = None;
        }
    }
}

pub struct Files {
    pub weights: PathBuf,
    pub vocabulary: Vec<u8>,
    pub generation: Generation,
}

impl Files {
    pub fn read(model: &str, weights: PathBuf) -> Done<Files> {
        let [vocabulary, settings] = companions(model) else { return Err(format!("{model} is not a speech model")) };
        let read = |name: &str| std::fs::read(weights.with_file_name(name)).map_err(|e| format!("cannot read {name}: {e}"));
        let generation = Generation::parse(&read(settings.file_name)?).map_err(|e| e.to_string())?;
        Ok(Files { vocabulary: read(vocabulary.file_name)?, generation, weights })
    }
}

pub struct Turn(MutexGuard<'static, Slot<Whisper>>);

impl Turn {
    pub fn take() -> Option<Turn> {
        match LOADED.try_lock() {
            Ok(slot) => Some(Turn(slot)),
            Err(TryLockError::Poisoned(broken)) => Some(Turn(broken.into_inner())),
            Err(TryLockError::WouldBlock) => None,
        }
    }

    pub fn whisper(&mut self, Files { weights, vocabulary, generation }: Files) -> l8engine_speech::Result<&Whisper> {
        self.0.get(weights, |weights| Whisper::load(weights, &vocabulary, generation))
    }

    pub fn finish(mut self) {
        self.0.keep(Instant::now() + KEPT, free());
    }
}

fn free() -> Option<u64> {
    sysinfo::memory().map(|memory| memory.available)
}

pub fn release(needed: bool, free: Option<u64>) {
    if let Some(mut turn) = Turn::take() {
        turn.0.release(Instant::now(), needed, free);
    }
}

pub struct SpeechModel {
    id: &'static str,
    weights: PathBuf,
}

impl SpeechModel {
    fn files(&self) -> Done<Files> {
        Files::read(self.id, self.weights.clone())
    }

    pub fn prepare(&self) -> Done<()> {
        let Some(mut turn) = Turn::take().filter(|turn| turn.0.may_load(&self.weights, free())) else { return Ok(()) };
        turn.whisper(self.files()?).map_err(|e| e.to_string())?;
        turn.0.keep(Instant::now() + WHILE_SPEAKING, free());
        Ok(())
    }

    pub fn listen(&self, pcm: &[i16], language: Option<&str>, stopped: &AtomicBool) -> Done<Transcript> {
        let is_stopped = || stopped.load(Ordering::Relaxed);
        let mut turn = loop {
            match Turn::take() {
                Some(turn) => break turn,
                None if is_stopped() => return Err(CANCELLED.into()),
                None => std::thread::sleep(TURN_POLL),
            }
        };
        let heard = turn.whisper(self.files()?).and_then(|whisper| whisper.transcribe(pcm, language, &|_| !is_stopped()));
        turn.finish();
        heard.map_err(|e| if e == Error::Cancelled { CANCELLED.into() } else { e.to_string() })
    }
}

impl Session {
    pub fn speech(&self) -> Option<SpeechModel> {
        self.speech_model().map(|(model, weights)| SpeechModel { id: model.id, weights })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::rc::Rc;

    const PLENTY: Option<u64> = Some(8 * GIB);

    fn slot() -> (Slot<Rc<()>>, Rc<()>) {
        let model = Rc::new(());
        let mut slot = Slot(None);
        slot.get("a".into(), |_| Ok::<_, ()>(model.clone())).unwrap();
        (slot, model)
    }

    fn is_loaded(model: &Rc<()>) -> bool {
        Rc::strong_count(model) == 2
    }

    #[test]
    fn a_loaded_model_is_used_again_and_never_held_twice() {
        let (mut slot, first) = slot();
        slot.get("a".into(), |_| Err::<Rc<()>, _>("loaded again")).unwrap();
        assert!(is_loaded(&first));
        slot.get("b".into(), |_| {
            assert!(!is_loaded(&first), "the old model leaves before the new one comes");
            Ok::<_, ()>(Rc::new(()))
        })
        .unwrap();
        assert!(slot.has(Path::new("b")) && !slot.has(Path::new("a")));
        assert!(slot.get("c".into(), |_| Err::<Rc<()>, _>("broken")).is_err());
        assert!(slot.0.is_none());
    }

    #[test]
    fn the_model_leaves_after_its_time_or_when_memory_is_needed() {
        let now = Instant::now();
        for (at, needed, free, stays) in [
            (now + KEPT - Duration::from_secs(1), false, PLENTY, true),
            (now + KEPT - Duration::from_secs(1), false, None, true),
            (now + KEPT, false, PLENTY, false),
            (now, true, PLENTY, false),
            (now, false, Some(FREE_TO_KEEP - 1), false),
        ] {
            let (mut slot, model) = slot();
            slot.keep(now + KEPT, PLENTY);
            slot.release(at, needed, free);
            assert_eq!(is_loaded(&model), stays, "{needed} {free:?}");
        }
    }

    #[test]
    fn little_memory_prevents_preparing_and_keeping() {
        let (mut slot, model) = slot();
        let other = Path::new("b");
        assert!(slot.may_load(Path::new("a"), Some(0)));
        assert!(slot.may_load(other, Some(FREE_TO_PREPARE)));
        assert!(!slot.may_load(other, Some(FREE_TO_PREPARE - 1)) && !slot.may_load(other, None));
        slot.keep(Instant::now() + KEPT, Some(FREE_TO_KEEP));
        assert!(is_loaded(&model));
        slot.keep(Instant::now() + KEPT, Some(FREE_TO_KEEP - 1));
        assert!(!is_loaded(&model));
    }
}
