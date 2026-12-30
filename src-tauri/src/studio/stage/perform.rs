use super::assets::Assets;
use super::job::{Gathered, Job, Outcome, Parcel, Picture};
use super::text::failure;
use super::types::StageJob;
use crate::ai::turn_log::TurnEvent;
use crate::studio::host::StudioHost;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};

const LOOK: Duration = Duration::from_millis(250);
const LOOKS_PER_PROJECT_CHECK: u32 = 8;
const RENDERED_SHARE: f64 = 0.97;
const STOPPED: &str = "Die Szene wurde angehalten.";
pub const NO_ANSWER: &str = "Die Szene ließ sich nicht starten: Das Fenster von l8editor antwortet nicht. Versuch es genau einmal erneut. Klappt es wieder nicht, bau die Einstellung ohne code_scene.";
pub const SILENT: &str = "Die Szene hat sich 90 Sekunden lang nicht gemeldet und wurde beendet. Mach sie einfacher: weniger Objekte, Teilchen und Schleifen, kleinere Bilder. Prüfe zuerst mit preview und count 1.";
const SHORT: &str = "Die Szene hat zu wenige Bilder geliefert. Versuch es noch einmal.";

pub trait Sink: Send + 'static {
    type Made: Send + 'static;
    fn picture(&mut self, picture: &Picture) -> Result<(), String>;
    fn finish(self) -> Result<Self::Made, String>;
}

pub struct Performed<T> {
    pub made: T,
    pub log: Vec<String>,
    pub gathered: Gathered,
}

fn work_off<S: Sink>(job: &Job, mut sink: S, mut parcels: mpsc::Receiver<Parcel>) -> Result<S::Made, String> {
    loop {
        match parcels.blocking_recv() {
            Some(Parcel::Picture(..)) | None if job.is_cancelled() => return Err(STOPPED.into()),
            Some(Parcel::Picture(picture, taken)) => {
                let _ = taken.send(());
                sink.picture(&picture)?;
                job.alive();
            }
            Some(Parcel::End) => return sink.finish(),
            None => return Err(STOPPED.into()),
        }
    }
}

async fn watch(host: &StudioHost<'_>, job: &Job, activity: &str) -> String {
    let (mut looks, mut shown) = (0_u32, None);
    let patience = &host.studio.stage.patience;
    loop {
        let received = job.received();
        if shown != Some(received) {
            shown = Some(received);
            let share = received as f64 / job.spec.expected().max(1) as f64;
            (host.report)(TurnEvent::Progress { text: activity.to_string(), share: share.min(1.0) * RENDERED_SHARE });
        }
        match job.quiet_for() {
            (false, quiet) if quiet >= patience.answer => return NO_ANSWER.into(),
            (true, quiet) if quiet >= patience.silence => return SILENT.into(),
            _ => tokio::time::sleep(LOOK).await,
        }
        looks += 1;
        if looks.is_multiple_of(LOOKS_PER_PROJECT_CHECK)
            && let Err(error) = host.read(|_| Ok(())).await
        {
            return error;
        }
    }
}

pub async fn perform<S: Sink>(host: &StudioHost<'_>, spec: StageJob, assets: Assets, activity: &str, sink: S) -> Result<Performed<S::Made>, String> {
    let (parcels, incoming) = mpsc::channel(1);
    let (ended, outcome) = oneshot::channel::<Outcome>();
    let job = Arc::new(Job::new(spec, assets, parcels, ended));
    let running = host.studio.stage.start(job.clone()).map_err(|_| NO_ANSWER.to_string())?;
    let worker = job.clone();
    let mut work = tauri::async_runtime::spawn_blocking(move || work_off(&worker, sink, incoming));
    let interrupted = |_| STOPPED.to_string();
    let told = tokio::select! {
        biased;
        outcome = outcome => match outcome {
            Ok(Outcome { error: Some(problem), log }) => Err(failure(&problem, &job.spec.code, &log)),
            Ok(_) if job.received() < job.spec.expected() => Err(SHORT.into()),
            Ok(Outcome { log, .. }) => Ok(log),
            Err(_) => Err(STOPPED.into()),
        },
        ended = &mut work => return Err(ended.map_err(interrupted)?.err().unwrap_or_else(|| STOPPED.into())),
        problem = watch(host, &job, activity) => Err(problem),
    };
    let log = match told {
        Ok(log) => log,
        Err(error) => {
            drop(running);
            let _ = work.await;
            return Err(error);
        }
    };
    job.end().await;
    let made = work.await.map_err(interrupted)??;
    let gathered = job.gathered();
    running.finish();
    Ok(Performed { made, log, gathered })
}
