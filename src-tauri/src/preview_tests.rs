use super::*;
use l8engine_automation::Backend;
use serde_json::{Value, json};

fn exec(backend: &mut Backend, command: &str, params: Value) -> Value {
    backend.exec(command, params).unwrap_or_else(|error| panic!("{command}: {error}"))
}

fn demo() -> Backend {
    let mut backend = Backend::headless(l8engine_host::session());
    exec(&mut backend, "file.openDemoProject", json!({}));
    backend
}

fn scene() -> (Backend, u64, u64) {
    let mut backend = Backend::headless(l8engine_host::session());
    exec(&mut backend, "comp.new", json!({"width":64,"height":36,"duration":4,"frameRate":10}));
    let base = exec(&mut backend, "layer.newSolid", json!({"color":"#203040"}))["layer"].as_u64().unwrap();
    let clip = exec(&mut backend, "layer.newShape", json!({"kind":"rect","size":[12,12],"position":[20,18],"fill":"#ff0000"}))["layer"].as_u64().unwrap();
    exec(&mut backend, "layer.timing", json!({"layers":[clip],"in":1,"out":2}));
    (backend, base, clip)
}

fn request(backend: &mut Backend, frames: std::ops::Range<u32>, max_side: u32) -> PreviewRequest {
    let session = backend.session().unwrap();
    let id = session.active_comp_id().unwrap();
    let frame_rate = session.project.comp(id).unwrap().frame_rate.as_f64();
    PreviewRequest { id: "test".into(), comp: id.0, frames: frames.collect(), frame_rate, max_side, first_frame: None }
}

fn run(backend: &mut Backend, request: &PreviewRequest) -> PreviewRun {
    PreviewRun::new(PreviewSource::capture(backend.session().unwrap(), request).unwrap(), request).unwrap()
}

fn store() -> FrameStore {
    FrameStore::with_budget(1 << 30, 1 << 24)
}

fn produce(run: &PreviewRun, store: &FrameStore) -> (Vec<u32>, Option<bool>) {
    let seen = Mutex::new((vec![], None));
    run.produce(store, &|progress| {
        let mut seen = seen.lock().unwrap();
        match progress {
            PreviewProgress::Frames { frames } => seen.0.extend(frames),
            PreviewProgress::Finished { complete } => seen.1 = Some(complete),
            PreviewProgress::Failed { error } => panic!("{error}"),
        }
        Ok(())
    })
    .unwrap();
    let (mut frames, complete) = seen.into_inner().unwrap();
    frames.sort_unstable();
    (frames, complete)
}

fn pixels(run: &PreviewRun, store: &FrameStore, frame: u32) -> Vec<u8> {
    let mut rgba = vec![0; (run.source.width * run.source.height * 4) as usize];
    unpack(&store.read(run.keys[&frame]).unwrap().unwrap(), run.source.width, &mut rgba).unwrap();
    rgba
}

#[test]
fn cached_frames_match_the_reference_renderer_without_touching_project_or_undo() {
    let mut backend = demo();
    let before = exec(&mut backend, "project.summary", json!({}));
    let undo = backend.session().unwrap().history.undo.len();
    let request = request(&mut backend, 0..90, 160);
    let (run, store) = (run(&mut backend, &request), store());
    assert_eq!(produce(&run, &store), ((0..90).collect(), Some(true)));
    for frame in [0, 7, 45, 89] {
        let reference = backend.render(None, Some(frame as f64 / request.frame_rate), 160).unwrap();
        let expected = image::load_from_memory(&reference.png).unwrap().to_rgba8();
        assert_eq!(&pixels(&run, &store, frame), expected.as_raw(), "frame {frame}");
    }
    assert_eq!(exec(&mut backend, "project.summary", json!({})), before);
    assert_eq!(backend.session().unwrap().history.undo.len(), undo);
}

#[test]
fn an_edit_renders_only_the_frames_it_changes_and_undo_finds_the_old_ones() {
    let (mut backend, _, clip) = scene();
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    let original = run(&mut backend, &request);
    produce(&original, &store);
    exec(&mut backend, "prop.set", json!({"layer":clip,"path":"transform/position","value":[40,18,0]}));
    let edited = run(&mut backend, &request);
    assert_eq!(edited.cached(&store), vec![[0, 9], [20, 39]]);
    assert_eq!(produce(&edited, &store).0, (10..20).collect::<Vec<_>>());
    for frame in [0, 9, 10, 19, 20, 39] {
        assert_eq!(pixels(&edited, &store, frame), edited.source.render(Tick::from_seconds_f64(frame as f64 / 10.0)), "frame {frame}");
    }
    exec(&mut backend, "edit.undo", json!({}));
    assert_eq!(run(&mut backend, &request).cached(&store), vec![[0, 39]]);
}

#[test]
fn trimming_a_clip_keeps_its_remaining_frames() {
    let (mut backend, _, clip) = scene();
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    exec(&mut backend, "layer.timing", json!({"layers":[clip],"in":1,"out":3}));
    let trimmed = run(&mut backend, &request);
    assert_eq!(trimmed.cached(&store), vec![[0, 39]]);
    for frame in [9, 10, 25, 30] {
        assert_eq!(pixels(&trimmed, &store, frame), trimmed.source.render(Tick::from_seconds_f64(frame as f64 / 10.0)), "frame {frame}");
    }
}

#[test]
fn edits_without_visible_effect_keep_every_frame() {
    let (mut backend, base, clip) = scene();
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    for (command, params) in [
        ("layer.rename", json!({"layer":clip,"name":"Anders"})),
        ("comp.workArea", json!({"start":1,"end":2})),
        ("layer.setSwitch", json!({"layers":[base],"switch":"lock","value":true})),
        ("layer.select", json!({"layers":[base]})),
        ("time.set", json!({"time":1.5})),
    ] {
        exec(&mut backend, command, params);
        assert_eq!(run(&mut backend, &request).cached(&store), vec![[0, 39]], "{command}");
    }
}

#[test]
fn changes_reach_frames_through_parents_and_adjustments() {
    let (mut backend, base, clip) = scene();
    let null = exec(&mut backend, "layer.newNull", json!({}))["layer"].as_u64().unwrap();
    exec(&mut backend, "layer.setParent", json!({"layers":[clip],"parent":null}));
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    exec(&mut backend, "prop.set", json!({"layer":null,"path":"transform/position","value":[50,30,0]}));
    let moved = run(&mut backend, &request);
    assert!(!store.contains(moved.keys[&15]));
    produce(&moved, &store);
    exec(&mut backend, "prop.set", json!({"layer":base,"path":"transform/opacity","value":50}));
    assert_eq!(run(&mut backend, &request).cached(&store), Vec::<[u32; 2]>::new());
}

#[test]
fn expressions_and_time_effects_invalidate_the_whole_range() {
    let (mut backend, base, clip) = scene();
    exec(&mut backend, "prop.setExpression", json!({"layer":clip,"path":"transform/rotation","expression":"time*90"}));
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    exec(&mut backend, "prop.set", json!({"layer":clip,"path":"transform/position","value":[40,18,0]}));
    assert!(run(&mut backend, &request).cached(&store).is_empty());
    let _ = base;
}

#[test]
fn identical_frames_are_rendered_once() {
    let (mut backend, _, clip) = scene();
    exec(&mut backend, "layer.delete", json!({"layers":[clip]}));
    let request = request(&mut backend, 0..40, 64);
    let run = run(&mut backend, &request);
    assert_eq!(run.jobs.len(), 1);
    assert_eq!(produce(&run, &store()), ((0..40).collect(), Some(true)));
}

#[test]
fn starts_with_the_requested_frame_and_reports_it_first() {
    let mut backend = demo();
    let mut request = request(&mut backend, 0..60, 64);
    request.first_frame = Some(30);
    let run = run(&mut backend, &request);
    assert_eq!(run.jobs[0].frames[0], 30);
    assert_eq!(run.jobs.last().unwrap().frames[0], 29);
}

#[test]
fn a_full_store_ends_the_run_with_a_playable_beginning() {
    let mut backend = demo();
    let request = request(&mut backend, 0..60, 160);
    let run = run(&mut backend, &request);
    let probe = pack_rgba(&run.source.render(Tick(0)), run.source.width).len() as u64;
    let store = FrameStore::with_budget(probe * 12, probe * 4);
    let (frames, complete) = produce(&run, &store);
    assert_eq!(complete, Some(false));
    assert!(frames.len() < 60 && frames.contains(&0), "{frames:?}");
    assert!(frames.iter().all(|frame| store.contains(run.keys[frame])));
}

#[test]
fn a_cancelled_run_stops_and_keeps_finished_frames() {
    let mut backend = demo();
    let request = request(&mut backend, 0..300, 160);
    let (first, store) = (run(&mut backend, &request), store());
    let outcome = first.produce(&store, &|_| {
        first.cancelled.store(true, Ordering::Relaxed);
        Ok(())
    });
    assert_eq!(outcome, Err(ENDED.into()));
    let kept: u32 = first.cached(&store).iter().map(|range| range[1] - range[0] + 1).sum();
    assert!((1..300).contains(&kept));
    let (rest, complete) = produce(&run(&mut backend, &request), &store);
    assert_eq!((rest.len() as u32 + kept, complete), (300, Some(true)));
}

#[test]
fn new_runs_replace_old_ones_and_early_cancellation_wins() {
    let mut backend = demo();
    let previews = Previews::default();
    let mut request = request(&mut backend, 0..5, 64);
    let first = Arc::new(run(&mut backend, &request));
    previews.activate(first.clone()).unwrap();
    request.id = "second".into();
    previews.activate(Arc::new(run(&mut backend, &request))).unwrap();
    assert!(first.stopped());
    assert!(previews.active("test").is_err() && previews.active("second").is_ok());
    previews.cancel("third").unwrap();
    request.id = "third".into();
    assert!(previews.activate(Arc::new(run(&mut backend, &request))).is_err());
    assert!(previews.active("second").is_ok());
}

#[test]
fn rejects_invalid_requests() {
    let mut backend = demo();
    let valid = request(&mut backend, 0..5, 64);
    assert!(valid.validate().is_ok());
    for change in [
        (|r: &mut PreviewRequest| r.frames.clear()) as fn(&mut PreviewRequest),
        |r| r.frames = vec![2, 1],
        |r| r.frames = (0..20_001).collect(),
        |r| r.frame_rate = f64::NAN,
        |r| r.frame_rate = 0.0,
        |r| r.max_side = 0,
        |r| r.max_side = 1921,
        |r| r.first_frame = Some(9),
        |r| r.id.clear(),
    ] {
        let mut invalid = valid.clone();
        change(&mut invalid);
        assert!(invalid.validate().is_err());
    }
}

#[test]
fn sound_chunks_join_without_gaps_and_silent_comps_stay_empty() {
    let mut backend = demo();
    let silent = request(&mut backend, 0..5, 64);
    assert!(run(&mut backend, &silent).source.mix(Tick(0), 100, 48_000).is_empty());
    let (mut backend, base, _) = scene();
    exec(&mut backend, "effect.apply", json!({"layers":[base],"effect":"Tone"}));
    let tone = request(&mut backend, 0..5, 64);
    let source = run(&mut backend, &tone).source;
    let whole = source.mix(Tick(0), 4_800, 48_000);
    assert_eq!(whole.len(), 4_800 * 8);
    assert!(whole.iter().any(|&byte| byte != 0));
    let parts = [source.mix(Tick(0), 2_400, 48_000), source.mix(Tick::from_units(2_400, 48_000), 2_400, 48_000)].concat();
    assert_eq!(parts, whole);
}

#[test]
fn progress_ranges_merge_neighbours() {
    assert_eq!(ranges(vec![]), Vec::<[u32; 2]>::new());
    assert_eq!(ranges(vec![4, 0, 1, 2, 9, 8]), vec![[0, 2], [4, 4], [8, 9]]);
}
