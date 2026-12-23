use std::sync::OnceLock;
use std::time::Duration;

const RESERVED_THREADS: usize = 2;
const MAX_WORKERS: usize = 16;
const BYTES_PER_PIXEL: u64 = 64;
const MEMORY_SHARE: u64 = 3;
const MEMORY_RETRY: Duration = Duration::from_millis(25);
static POOL: OnceLock<Result<rayon::ThreadPool, String>> = OnceLock::new();

fn pool() -> Result<&'static rayon::ThreadPool, String> {
    POOL.get_or_init(|| {
        let workers = std::env::var("RAYON_NUM_THREADS")
            .ok()
            .and_then(|value| value.parse::<usize>().ok())
            .filter(|&count| count > 0)
            .unwrap_or_else(|| {
                std::thread::available_parallelism().map_or(1, |count| count.get().saturating_sub(RESERVED_THREADS).clamp(1, MAX_WORKERS))
            });
        rayon::ThreadPoolBuilder::new()
            .num_threads(workers)
            .thread_name(|index| format!("l8-preview-{index}"))
            .start_handler(|_| crate::preview_activity::configure_worker())
            .build()
            .map_err(|error| format!("Vorschau-Worker konnte nicht gestartet werden: {error}"))
    })
    .as_ref()
    .map_err(Clone::clone)
}

pub fn run<T: Send>(work: impl FnOnce() -> T + Send) -> Result<T, String> {
    if rayon::current_thread_index().is_some() {
        return Ok(work());
    }
    Ok(pool()?.install(work))
}

pub fn frame_workers(pixels: u64) -> Result<usize, String> {
    Ok(frames_in_flight(pixels, crate::system_limits::free_memory()).min(pool()?.current_num_threads()))
}

pub fn each_frame_worker(active: usize, work: impl Fn() + Sync) -> Result<(), String> {
    pool()?.broadcast(|context| {
        if context.index() < active {
            work();
        }
    });
    Ok(())
}

pub fn wait_for_memory(pixels: u64, stopped: impl Fn() -> bool) {
    while rayon::current_thread_index().is_some_and(|index| index > 0) && !stopped() && frames_in_flight(pixels, crate::system_limits::free_memory()) < 2 {
        std::thread::sleep(MEMORY_RETRY);
    }
}

fn frames_in_flight(pixels: u64, free_memory: Option<u64>) -> usize {
    let affordable = free_memory.map_or(1, |free| free / MEMORY_SHARE / (pixels * BYTES_PER_PIXEL).max(1));
    usize::try_from(affordable).unwrap_or(usize::MAX).max(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn little_memory_limits_parallel_frames_but_never_stops_rendering() {
        let full_hd = 1920 * 1080;
        assert_eq!(frames_in_flight(full_hd, Some(0)), 1);
        assert_eq!(frames_in_flight(full_hd, None), 1);
        assert_eq!(frames_in_flight(full_hd, Some(512 << 20)), 1);
        assert_eq!(frames_in_flight(full_hd, Some(2 << 30)), 5);
        assert!(frames_in_flight(full_hd, Some(8 << 30)) > MAX_WORKERS);
    }
}
