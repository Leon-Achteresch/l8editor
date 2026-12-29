//! How long drawing may take and how much it may hold: one deadline for everything a thread
//! draws for a preview. Without a deadline nothing in here changes what is drawn; with one,
//! drawing that asks for too much is given up as a whole instead of being simplified.

use std::cell::RefCell;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use web_time::Instant;

#[derive(Clone)]
pub struct Deadline {
    at: Instant,
    given_up: Arc<AtomicBool>,
}

impl Deadline {
    fn passed(&self) -> bool {
        self.given_up.load(Ordering::Relaxed) || Instant::now() >= self.at
    }
}

thread_local! {
    static DEADLINE: RefCell<Option<Deadline>> = const { RefCell::new(None) };
}

/// Runs `work` until `deadline`: what it draws from then on is incomplete ([`out_of_time`]).
pub fn limited<R>(deadline: Option<Instant>, work: impl FnOnce() -> R) -> R {
    helping(deadline.map(|at| Deadline { at, given_up: Arc::default() }), work)
}

/// [`limited`], or just `work` when this thread already works towards `deadline`.
pub fn under<R>(deadline: Option<Instant>, work: impl FnOnce() -> R) -> R {
    if DEADLINE.with_borrow(|known| known.as_ref().map(|known| known.at) == deadline) { work() } else { limited(deadline, work) }
}

/// Runs a part of the work of another thread, whose [`deadline`] this one shares meanwhile.
pub fn helping<R>(deadline: Option<Deadline>, work: impl FnOnce() -> R) -> R {
    struct Restore(Option<Deadline>);
    impl Drop for Restore {
        fn drop(&mut self) {
            DEADLINE.set(self.0.take());
        }
    }
    let _restore = Restore(DEADLINE.replace(deadline));
    work()
}

/// Whether the work running on this thread has to stop.
pub fn out_of_time() -> bool {
    DEADLINE.with_borrow(|deadline| deadline.as_ref().is_some_and(Deadline::passed))
}

/// This thread's deadline, to pass on to rayon's threads.
pub fn deadline() -> Option<Deadline> {
    DEADLINE.with_borrow(Clone::clone)
}

pub fn passed(deadline: &Option<Deadline>) -> bool {
    deadline.as_ref().is_some_and(Deadline::passed)
}

/// When this thread has to be done.
pub fn due() -> Option<Instant> {
    DEADLINE.with_borrow(|deadline| deadline.as_ref().map(|deadline| deadline.at))
}

/// Whether `wanted` is more than the `most` a preview with a deadline may ask for. That work is
/// given up at once. Always `false` without a deadline.
pub fn exceeds(wanted: f64, most: f64) -> bool {
    DEADLINE.with_borrow(|deadline| {
        let too_much = deadline.as_ref().filter(|_| wanted.is_nan() || wanted > most);
        too_much.inspect(|deadline| deadline.given_up.store(true, Ordering::Relaxed)).is_some()
    })
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;

    #[test]
    fn a_deadline_holds_for_its_work_only() {
        let soon = Instant::now() + Duration::from_secs(60);
        assert!(limited(Some(Instant::now()), || out_of_time() && !limited(Some(soon), out_of_time) && out_of_time()));
        assert!(limited(Some(Instant::now()), || !under(None, out_of_time) && under(due(), out_of_time)));
        assert!(!out_of_time());
    }

    #[test]
    fn asking_for_too_much_ends_the_work_on_every_thread_that_helps() {
        let soon = Instant::now() + Duration::from_secs(60);
        assert!(!exceeds(f64::INFINITY, 1.0) && !out_of_time());
        limited(Some(soon), || {
            assert!(!exceeds(1.0, 1.0) && !out_of_time());
            let shared = deadline();
            std::thread::scope(|scope| scope.spawn(|| helping(shared, || assert!(exceeds(f64::NAN, 1.0)))).join()).unwrap();
            assert!(out_of_time() && under(Some(soon), out_of_time));
        });
        assert!(!out_of_time());
    }
}
