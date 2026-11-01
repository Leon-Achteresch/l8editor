//! Isolate user-requested preview work from the editor's general Rayon work.
use std::sync::OnceLock;

const MAX_WORKERS: usize = 4;
static POOL: OnceLock<Result<rayon::ThreadPool, String>> = OnceLock::new();

pub fn run<T: Send>(work: impl FnOnce() -> T + Send) -> Result<T, String> {
    // Explicit pools (including the one-worker correctness tests) keep control
    // of their resource limits and never wait on a second pool.
    if rayon::current_thread_index().is_some() {
        return Ok(work());
    }
    let pool = POOL
        .get_or_init(|| {
            let workers = std::env::var("RAYON_NUM_THREADS")
                .ok()
                .and_then(|value| value.parse::<usize>().ok())
                .filter(|&count| count > 0)
                .unwrap_or_else(|| {
                    std::thread::available_parallelism()
                        .map_or(1, |count| count.get().min(MAX_WORKERS))
                });
            rayon::ThreadPoolBuilder::new()
                .num_threads(workers)
                .thread_name(|index| format!("l8-preview-{index}"))
                .start_handler(|_| crate::preview_activity::configure_worker())
                .build()
                .map_err(|error| format!("Vorschau-Worker konnte nicht gestartet werden: {error}"))
        })
        .as_ref()
        .map_err(Clone::clone)?;
    Ok(pool.install(work))
}
