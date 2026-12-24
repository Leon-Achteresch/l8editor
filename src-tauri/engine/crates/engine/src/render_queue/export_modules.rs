use super::{Arc, AtomicBool, CANCELLED, ExportJob, ExportResult, Exporter, JobShared, KeptOutput, Ordering, RenderQueueItem, Work, lock};

pub(super) async fn run(
    work: &Work,
    modules: &[(RenderQueueItem, String)],
    shared: &JobShared,
    notify: &mut dyn FnMut(&JobShared),
    (started, item_started): (web_time::Instant, web_time::Instant),
    kept: &mut Vec<KeptOutput>,
) -> Result<ExportResult, String> {
    let planned: Vec<String> = work.items.iter().flatten().map(|(_, path)| path.clone()).collect();
    let cache = Arc::new(l8engine_render::LayerCache::default());
    let jobs: Vec<_> = modules
        .iter()
        .enumerate()
        .map(|(index, (item, path))| ExportJob {
            project: &work.project,
            footage: work.footage.as_ref(),
            expr: work.expr.as_deref(),
            accel: work.accel.as_deref(),
            item,
            path,
            storage: work.storage.as_deref(),
            label: format!("#{} {} (output module {})", item.id, work.project.item(item.comp).map(|item| item.name.as_str()).unwrap_or_default(), index + 1),
            nested_switches: work.nested_switches,
            planned: &planned,
            cache: Some(cache.clone()),
        })
        .collect();
    let mut frames = vec![(0, 0); jobs.len()];
    let mut update = |index: usize, done: u64, total: u64| {
        frames[index] = (done, total);
        let mut state = lock(&shared.state);
        state.done = frames.iter().map(|(done, _)| *done).sum();
        // Include modules not started yet so progress never reaches 100% early.
        state.total = frames.iter().map(|(_, n)| if *n == 0 { total } else { *n }).sum();
        state.elapsed = started.elapsed().as_secs_f64();
        state.item_elapsed = item_started.elapsed().as_secs_f64();
        state.remaining = (state.done > 0).then(|| state.item_elapsed / state.done as f64 * state.total.saturating_sub(state.done) as f64);
        drop(state);
        notify(shared);
        !shared.cancel.load(Ordering::Relaxed)
    };
    // A GPU's in-flight limit applies to the whole device; keep those modules serial.
    #[cfg(not(target_arch = "wasm32"))]
    if work.parallel_outputs
        && jobs.len() > 1
        && jobs.iter().all(|job| !job.item.settings.skip_existing)
        && work.accel.as_ref().is_none_or(|gpu| !gpu.available())
    {
        return parallel(work.exporter.as_ref(), &jobs, &mut update, kept);
    }
    let mut first = None;
    for (index, job) in jobs.iter().enumerate() {
        let mut result = work.exporter.export_async(job, &mut |done, total| update(index, done, total)).await?;
        kept.append(&mut result.kept);
        first.get_or_insert(result);
    }
    first.ok_or_else(|| "no output module".into())
}

#[cfg(not(target_arch = "wasm32"))]
fn parallel(
    exporter: &dyn Exporter,
    jobs: &[ExportJob<'_>],
    progress: &mut dyn FnMut(usize, u64, u64) -> bool,
    kept: &mut Vec<KeptOutput>,
) -> Result<ExportResult, String> {
    enum Message {
        Progress(usize, u64, u64),
        Finished(usize, Result<ExportResult, String>),
    }
    const MAX_OUTPUTS_AT_ONCE: usize = 2;
    let cancelled = AtomicBool::new(false);
    let mut first = None;
    let mut failure = None;
    for (batch, chunk) in jobs.chunks(MAX_OUTPUTS_AT_ONCE).enumerate() {
        if cancelled.load(Ordering::Relaxed) {
            break;
        }
        std::thread::scope(|scope| {
            let (sender, receiver) = std::sync::mpsc::channel();
            for (offset, job) in chunk.iter().enumerate() {
                let sender = sender.clone();
                let cancelled = &cancelled;
                let index = batch * MAX_OUTPUTS_AT_ONCE + offset;
                scope.spawn(move || {
                    let result = crate::guard::guarded("export output module", || {
                        exporter
                            .export(job, &mut |done, total| {
                                let _ = sender.send(Message::Progress(index, done, total));
                                !cancelled.load(Ordering::Relaxed)
                            })
                            .map_err(crate::EngineError::Other)
                    })
                    .map_err(|error| error.to_string());
                    let _ = sender.send(Message::Finished(index, result));
                });
            }
            drop(sender);
            for message in receiver {
                match message {
                    Message::Progress(index, done, total) => {
                        if !progress(index, done, total) {
                            cancelled.store(true, Ordering::Relaxed);
                        }
                    }
                    Message::Finished(index, Ok(mut result)) => {
                        kept.append(&mut result.kept);
                        if index == 0 {
                            first = Some(result);
                        }
                    }
                    Message::Finished(_, Err(error)) => {
                        // Preserve the actual failure rather than a sibling's cancellation.
                        if failure.is_none() || failure.as_deref() == Some(CANCELLED) {
                            failure = Some(error);
                        }
                        cancelled.store(true, Ordering::Relaxed);
                    }
                }
            }
        });
    }
    if let Some(error) = failure {
        return Err(error);
    }
    if cancelled.load(Ordering::Relaxed) {
        return Err(CANCELLED.into());
    }
    first.ok_or_else(|| "no output module".into())
}
