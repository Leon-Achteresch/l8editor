use super::super::clip_tests::sliding_square;
use super::super::events::Direction;
use super::super::footage::Clip;
use super::*;

fn analyse(clip: &Clip, budget: Duration) -> Result<Analysis, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    run(clip, Range { start: 0.0, end: MAX_SECONDS }, &Job { cancel: &cancel, progress: &|_| {}, budget })
}

#[test]
fn ranges_stay_inside_the_video_and_below_the_limit() {
    let range = |start, end, duration| {
        let range = Range { start, end }.within(duration);
        (range.start, range.end)
    };
    assert_eq!(range(0.0, 500.0, 10.0), (0.0, 10.0));
    assert_eq!(range(100.0, 900.0, 2700.0), (100.0, 160.0));
    assert_eq!(range(50.0, 60.0, 10.0), (9.8, 10.0));
    assert_eq!(range(0.0, 60.0, 0.1), (0.0, 0.1));
    assert_eq!(range(0.0, 60.0, 0.0), (0.0, 0.0));
}

#[test]
fn an_exported_video_is_read_back_with_its_motion_and_colors() {
    let video = sliding_square(320, 180, 1.0, "h264");
    let clip = Clip::open(&video.path).unwrap();
    let result = analyse(&clip, TIME_BUDGET).unwrap();
    assert_eq!((result.size, result.samples.len(), result.still, result.complete), ((320, 180), 30, false, true));
    assert_eq!(result.events.len(), 1, "{:?}", result.events);
    assert_eq!(result.events[0].direction, Direction::Right);
    assert!(result.cuts.is_empty() && result.silent && result.beat.is_none());
    assert_eq!(result.swatches.len(), 2, "{:?}", result.swatches);
}

#[test]
fn a_spent_time_budget_keeps_what_was_read_and_shortens_the_range() {
    let video = sliding_square(64, 36, 2.0, "gif");
    let clip = Clip::open(&video.path).unwrap();
    let result = analyse(&clip, Duration::ZERO).unwrap();
    assert_eq!((result.samples.len(), result.complete), (BATCH, false));
    assert!(result.range.end < 1.0, "{:?}", result.range);
}

#[test]
fn cancelling_stops_the_analysis() {
    let video = sliding_square(64, 36, 1.0, "gif");
    let clip = Clip::open(&video.path).unwrap();
    let cancel = Arc::new(AtomicBool::new(false));
    let stop = |_| cancel.store(true, Ordering::Relaxed);
    let result = run(&clip, Range { start: 0.0, end: 1.0 }, &Job { cancel: &cancel, progress: &stop, budget: TIME_BUDGET });
    assert_eq!(result.err().as_deref(), Some(CANCELLED));
}
