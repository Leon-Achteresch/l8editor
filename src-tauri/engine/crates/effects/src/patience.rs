//! How long drawing may take: one deadline for everything a thread evaluates for a preview.

use std::cell::Cell;

use web_time::Instant;

thread_local! {
    static DEADLINE: Cell<Option<Instant>> = const { Cell::new(None) };
}

/// Runs `work`, whose evaluation of layers on this thread gives up at `deadline`: what it
/// returns from then on is incomplete ([`out_of_time`]).
pub fn limited<R>(deadline: Option<Instant>, work: impl FnOnce() -> R) -> R {
    struct Restore(Option<Instant>);
    impl Drop for Restore {
        fn drop(&mut self) {
            DEADLINE.set(self.0);
        }
    }
    let _restore = Restore(DEADLINE.replace(deadline));
    work()
}

/// Whether the deadline of the [`limited`] work running on this thread has passed.
pub fn out_of_time() -> bool {
    passed(deadline())
}

/// This thread's deadline, for kernels that ask [`passed`] on rayon's threads.
pub fn deadline() -> Option<Instant> {
    DEADLINE.get()
}

/// Gives the running [`limited`] work up at once: it asks for more than a preview may take.
pub fn give_up() {
    DEADLINE.set(DEADLINE.get().map(|deadline| deadline.min(Instant::now())));
}

pub fn passed(deadline: Option<Instant>) -> bool {
    deadline.is_some_and(|deadline| Instant::now() >= deadline)
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;
    use crate::util::SimCache;

    #[test]
    fn a_deadline_holds_for_its_work_only() {
        let soon = Instant::now() + Duration::from_secs(60);
        assert!(limited(Some(Instant::now()), || out_of_time() && !limited(Some(soon), out_of_time) && out_of_time()));
        limited(Some(soon), || {
            give_up();
            assert!(out_of_time());
        });
        give_up();
        assert!(!out_of_time());
    }

    #[test]
    fn a_simulation_stops_in_time_and_goes_on_from_there() {
        static CACHE: SimCache<u64> = SimCache::new(1);
        let slow = |state: &mut u64, _: u64| {
            std::thread::sleep(Duration::from_millis(5));
            *state += 1;
        };
        let first = *limited(Some(Instant::now() + Duration::from_millis(60)), || CACHE.run(1, 100, || 0, slow));
        assert!(first > 0 && first < 100, "{first}");
        let mut steps = 0;
        let whole = *CACHE.run(
            1,
            100,
            || 0,
            |state, _| {
                steps += 1;
                *state += 1;
            },
        );
        assert_eq!((whole, steps), (100, 100 - first));
    }
}
