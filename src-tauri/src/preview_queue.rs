use std::collections::BTreeSet;
use std::sync::{Condvar, Mutex, MutexGuard};
use std::time::Duration;

const RETRY: Duration = Duration::from_millis(25);

#[derive(Default)]
struct Line {
    next: usize,
    open: BTreeSet<usize>,
}

pub struct PreviewQueue {
    line: Mutex<Line>,
    moved: Condvar,
    count: usize,
}

impl PreviewQueue {
    pub fn new(count: usize) -> Self {
        Self { line: Mutex::default(), moved: Condvar::new(), count }
    }

    fn line(&self) -> Result<MutexGuard<'_, Line>, String> {
        self.line.lock().map_err(|_| "Vorschau-Warteschlange ist nicht verfügbar".into())
    }

    pub fn is_empty(&self) -> bool {
        self.line().map_or(true, |line| line.next >= self.count)
    }

    pub fn claim(&self) -> Result<Option<usize>, String> {
        let mut line = self.line()?;
        let index = line.next;
        if index >= self.count {
            return Ok(None);
        }
        line.next += 1;
        line.open.insert(index);
        Ok(Some(index))
    }

    pub fn finish(&self, index: usize) -> Result<(), String> {
        self.line()?.open.remove(&index);
        self.moved.notify_all();
        Ok(())
    }

    pub fn wait_for_turn(&self, index: usize, ended: impl Fn() -> bool, room_for: impl Fn(usize) -> Result<bool, String>) -> Result<(), String> {
        let mut line = self.line()?;
        loop {
            let earlier = line.open.range(..index).count();
            if earlier == 0 || ended() || room_for(earlier + 1)? {
                return Ok(());
            }
            line = self.moved.wait_timeout(line, RETRY).map_err(|_| "Vorschau-Warteschlange ist nicht verfügbar")?.0;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicBool, Ordering};

    #[test]
    fn a_later_frame_waits_for_earlier_ones_only_while_room_is_short() {
        let queue = PreviewQueue::new(3);
        assert_eq!((queue.claim(), queue.claim(), queue.claim(), queue.claim()), (Ok(Some(0)), Ok(Some(1)), Ok(Some(2)), Ok(None)));
        assert!(queue.is_empty());
        queue.wait_for_turn(2, || false, |frames| Ok(frames <= 3)).unwrap();
        queue.wait_for_turn(0, || false, |_| Ok(false)).unwrap();
        let first_done = AtomicBool::new(false);
        std::thread::scope(|scope| {
            scope.spawn(|| {
                queue.wait_for_turn(1, || false, |_| Ok(false)).unwrap();
                assert!(first_done.load(Ordering::SeqCst));
            });
            std::thread::sleep(RETRY * 2);
            first_done.store(true, Ordering::SeqCst);
            queue.finish(0).unwrap();
        });
        queue.wait_for_turn(2, || true, |_| Ok(false)).unwrap();
    }
}
