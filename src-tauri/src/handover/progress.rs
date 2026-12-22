use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

const REPORT_INTERVAL: Duration = Duration::from_millis(100);

pub struct Progress<'a> {
    cancelled: &'a AtomicBool,
    report: &'a dyn Fn(u64, u64),
    done: u64,
    total: u64,
    reported: Instant,
}

impl<'a> Progress<'a> {
    pub fn new(cancelled: &'a AtomicBool, report: &'a dyn Fn(u64, u64)) -> Self {
        Self { cancelled, report, done: 0, total: 0, reported: Instant::now() }
    }

    pub fn begin(&mut self, total: u64) {
        self.total = total;
        (self.report)(0, total);
    }

    pub fn advance(&mut self, bytes: u64) -> bool {
        self.done = self.done.saturating_add(bytes);
        if self.reported.elapsed() >= REPORT_INTERVAL {
            self.reported = Instant::now();
            (self.report)(self.done.min(self.total), self.total);
        }
        !self.cancelled.load(Ordering::Relaxed)
    }
}
