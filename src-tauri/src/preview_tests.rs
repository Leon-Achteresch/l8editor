use super::*;
use l8engine_automation::Backend;
use l8engine_engine::project::{Layer, Property, Value as PropertyValue};
use l8engine_engine::render::EvalCtx;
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
    run.produce(run.plan(store).1, store, &|progress| {
        let mut seen = seen.lock().unwrap();
        match progress {
            PreviewProgress::Frames { frames } => seen.0.extend(frames),
            PreviewProgress::Dropped { frames } => seen.0.retain(|frame| !frames.contains(frame)),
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
    assert_eq!(edited.plan(&store).0, vec![[0, 9], [20, 39]]);
    assert_eq!(produce(&edited, &store).0, (10..20).collect::<Vec<_>>());
    for frame in [0, 9, 10, 19, 20, 39] {
        assert_eq!(pixels(&edited, &store, frame), edited.source.render(Tick::from_seconds_f64(frame as f64 / 10.0)), "frame {frame}");
    }
    exec(&mut backend, "edit.undo", json!({}));
    assert_eq!(run(&mut backend, &request).plan(&store).0, vec![[0, 39]]);
}

#[test]
fn trimming_a_clip_keeps_its_remaining_frames() {
    let (mut backend, _, clip) = scene();
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    exec(&mut backend, "layer.timing", json!({"layers":[clip],"in":1,"out":3}));
    let trimmed = run(&mut backend, &request);
    assert_eq!(trimmed.plan(&store).0, vec![[0, 39]]);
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
        assert_eq!(run(&mut backend, &request).plan(&store).0, vec![[0, 39]], "{command}");
    }
}

#[test]
fn changes_reach_frames_through_parents_and_adjustments() {
    let (mut backend, base, clip) = scene();
    let parent = exec(&mut backend, "layer.newNull", json!({}))["layer"].as_u64().unwrap();
    exec(&mut backend, "layer.setParent", json!({"layers":[clip],"parent":parent}));
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    exec(&mut backend, "prop.set", json!({"layer":parent,"path":"transform/position","value":[50,30,0]}));
    let moved = run(&mut backend, &request);
    assert!(!store.contains(moved.keys[&15]));
    produce(&moved, &store);
    exec(&mut backend, "prop.set", json!({"layer":base,"path":"transform/opacity","value":50}));
    assert_eq!(run(&mut backend, &request).plan(&store).0, Vec::<[u32; 2]>::new());
}

#[test]
fn expressions_and_time_effects_invalidate_the_whole_range() {
    let (mut backend, base, clip) = scene();
    exec(&mut backend, "prop.setExpression", json!({"layer":clip,"path":"transform/rotation","expression":"time*90"}));
    let request = request(&mut backend, 0..40, 64);
    let store = store();
    produce(&run(&mut backend, &request), &store);
    exec(&mut backend, "prop.set", json!({"layer":clip,"path":"transform/position","value":[40,18,0]}));
    assert!(run(&mut backend, &request).plan(&store).0.is_empty());
    let _ = base;
}

#[test]
fn identical_frames_are_rendered_once() {
    let (mut backend, _, clip) = scene();
    exec(&mut backend, "edit.clear", json!({"layers":[clip]}));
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
    assert!((8..60).contains(&frames.len()), "{frames:?}");
    assert_eq!(frames, (0..frames.len() as u32).collect::<Vec<_>>());
    assert!(store.bytes() <= probe * 12);
    assert!(frames.iter().all(|frame| store.contains(run.keys[frame])));
}

struct SlowFrame {
    host: Arc<dyn ExprHost>,
    time: Tick,
}

impl ExprHost for SlowFrame {
    fn eval(&self, ctx: &EvalCtx, layer: &Layer, prop: &Property, value: &PropertyValue) -> Result<PropertyValue, String> {
        if ctx.time == self.time {
            std::thread::sleep(Duration::from_millis(150));
        }
        self.host.eval(ctx, layer, prop, value)
    }
}

fn animated_scene() -> Backend {
    let (mut backend, base, clip) = scene();
    exec(&mut backend, "edit.clear", json!({"layers":[clip]}));
    exec(&mut backend, "prop.setExpression", json!({"layer":base,"path":"transform/opacity","expression":"40+time*10"}));
    backend
}

fn store_for(run: &PreviewRun, frames: u64) -> FrameStore {
    let largest = run.jobs.iter().map(|job| pack_rgba(&run.source.render(job.time), run.source.width).len() as u64).max().unwrap();
    FrameStore::with_budget(largest * frames, largest * 4)
}

#[test]
fn a_frame_that_finishes_late_keeps_its_place_in_a_full_store() {
    let mut backend = animated_scene();
    let request = request(&mut backend, 0..40, 64);
    for slow in [0, 3, 9] {
        let mut run = run(&mut backend, &request);
        let store = store_for(&run, 12);
        let (host, time) = (run.source.expr.take().unwrap(), run.source.time_of(slow, request.frame_rate));
        run.source.expr = Some(Arc::new(SlowFrame { host, time }));
        let (frames, complete) = produce(&run, &store);
        assert_eq!(complete, Some(false));
        assert!(frames.len() >= 12, "frame {slow} was slow, kept {frames:?}");
        assert_eq!(frames, (0..frames.len() as u32).collect::<Vec<_>>(), "frame {slow} was slow");
    }
}

#[test]
fn later_frames_from_an_earlier_run_make_room_for_the_beginning() {
    let mut backend = animated_scene();
    let mut request = request(&mut backend, 0..40, 64);
    request.first_frame = Some(20);
    let later = run(&mut backend, &request);
    let store = store_for(&later, 12);
    produce(&later, &store);
    request.first_frame = None;
    let beginning = run(&mut backend, &request);
    let (cached, missing) = beginning.plan(&store);
    assert_eq!(cached.first().map(|range| range[0]), Some(20));
    let ready = Mutex::new(cached.into_iter().flat_map(|[from, to]| from..=to).collect::<Vec<_>>());
    beginning
        .produce(missing, &store, &|progress| {
            match progress {
                PreviewProgress::Frames { frames } => ready.lock().unwrap().extend(frames),
                PreviewProgress::Dropped { frames } => ready.lock().unwrap().retain(|frame| !frames.contains(frame)),
                PreviewProgress::Finished { complete } => assert!(!complete),
                PreviewProgress::Failed { error } => panic!("{error}"),
            }
            Ok(())
        })
        .unwrap();
    let ready = ranges(ready.into_inner().unwrap());
    assert_eq!(ready, beginning.plan(&store).0);
    assert!(ready[0][0] == 0 && ready[0][1] >= 8, "{ready:?}");
}

#[test]
fn a_cancelled_run_stops_and_keeps_finished_frames() {
    let mut backend = demo();
    let request = request(&mut backend, 0..300, 160);
    let (first, store) = (run(&mut backend, &request), store());
    let outcome = first.produce(first.plan(&store).1, &store, &|_| {
        first.cancelled.store(true, Ordering::Relaxed);
        Ok(())
    });
    assert_eq!(outcome, Err(ENDED.into()));
    let kept: u32 = first.plan(&store).0.iter().map(|range| range[1] - range[0] + 1).sum();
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
    previews.activate(first.clone(), 0, &SharedFrames::default()).unwrap();
    request.id = "second".into();
    previews.activate(Arc::new(run(&mut backend, &request)), 0, &SharedFrames::default()).unwrap();
    assert!(first.stopped());
    assert!(previews.active("test").is_err() && previews.active("second").is_ok());
    previews.cancel("third").unwrap();
    request.id = "third".into();
    assert!(previews.activate(Arc::new(run(&mut backend, &request)), 0, &SharedFrames::default()).is_err());
    assert!(previews.active("second").is_ok());
}

#[test]
fn a_reload_also_ends_a_run_that_is_still_starting() {
    let mut backend = demo();
    let previews = Previews::default();
    let request = request(&mut backend, 0..5, 64);
    let stops = previews.stops().unwrap();
    previews.stop().unwrap();
    assert!(previews.activate(Arc::new(run(&mut backend, &request)), stops, &SharedFrames::default()).is_err());
    let stops = previews.stops().unwrap();
    assert!(previews.activate(Arc::new(run(&mut backend, &request)), stops, &SharedFrames::default()).is_ok());
}

#[test]
fn rejects_invalid_requests() {
    let mut backend = demo();
    let valid = request(&mut backend, 0..5, 64);
    assert!(valid.validate().is_ok());
    for change in [
        (|r: &mut PreviewRequest| r.frames.clear()) as fn(&mut PreviewRequest),
        |r| r.frames = vec![2, 1],
        |r| r.frames = (0..=MAX_FRAMES as u32).collect(),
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
fn layers_that_add_up_too_loud_stay_below_the_ceiling_like_in_the_export() {
    let (mut backend, base, clip) = scene();
    exec(&mut backend, "effect.apply", json!({"layers":[base, clip],"effect":"Tone"}));
    exec(&mut backend, "layer.timing", json!({"layers":[clip],"in":0,"out":2}));
    for layer in [base, clip] {
        exec(&mut backend, "prop.set", json!({"layer":layer,"path":"effects/#1/level","value":80}));
    }
    let session = backend.session().unwrap();
    let comp = session.active_comp_id().unwrap();
    let raw = l8engine_engine::render::audio::mix_comp(&session.project, session.footage.as_ref(), None, comp, Tick(0), 48_000, 48_000);
    let peak = |samples: &[f32]| samples.iter().fold(0.0f32, |most, sample| most.max(sample.abs()));
    assert!(peak(&raw) > 1.0, "{}", peak(&raw));
    let request = request(&mut backend, 0..5, 64);
    let bytes = run(&mut backend, &request).source.mix(Tick(0), 48_000, 48_000);
    let heard: Vec<f32> = bytes.as_chunks::<4>().0.iter().map(|sample| f32::from_le_bytes(*sample)).collect();
    let ceiling = l8engine_engine::render::audio::db_to_gain(l8engine_engine::render::audio::CEILING_DB);
    assert!(peak(&heard) <= ceiling && peak(&heard) > ceiling * 0.95, "{}", peak(&heard));
}

#[test]
fn emoji_of_this_system_look_the_same_in_every_text_color() {
    let drawn = |text: &str, color: &str| {
        let mut backend = Backend::headless(l8engine_host::session());
        exec(&mut backend, "comp.new", json!({"width":480,"height":270,"duration":2,"frameRate":10}));
        exec(&mut backend, "layer.newText", json!({"text":text,"size":120,"fill":color,"position":[60,190]}));
        let request = request(&mut backend, 0..1, 480);
        run(&mut backend, &request).source.render(Tick(0))
    };
    let colored = |pixels: &[u8]| {
        let spread = |&&[r, g, b, _]: &&[u8; 4]| r.max(g).max(b) - r.min(g).min(b) > 60;
        pixels.as_chunks::<4>().0.iter().filter(spread).count()
    };
    let nothing = drawn(" ", "#ffffff");
    assert!(drawn("Ab", "#ffffff") != drawn("Ab", "#0000ff") && colored(&drawn("Ab", "#ffffff")) == 0);
    let known = l8engine_engine::text::resolve("Inter", "Regular").face;
    for emoji in ["😀", "👍🏽", "👨‍👩‍👧‍👦", "❤️", "🏳️‍🌈", "1️⃣", "⭐"] {
        if l8engine_engine::text::emoji::face_for(emoji, known).is_none() {
            assert!(cfg!(target_os = "linux"), "no color font draws {emoji}");
            eprintln!("skipped {emoji}: this system has no color emoji font");
            continue;
        }
        let [white, blue] = ["#ffffff", "#0000ff"].map(|color| drawn(emoji, color));
        assert!(white == blue && white != nothing, "{emoji}");
        assert!(emoji != "😀" || colored(&white) > 800, "{} colored pixels", colored(&white));
    }
}

fn rate_scene(frame_rate: f64, first: u32) -> (Backend, PreviewRequest) {
    let mut backend = Backend::headless(l8engine_host::session());
    exec(&mut backend, "comp.new", json!({"width":64,"height":36,"duration":4,"frameRate":frame_rate}));
    let clip = exec(&mut backend, "layer.newSolid", json!({"color":"#ffffff"}))["layer"].as_u64().unwrap();
    let mut request = request(&mut backend, 0..first * 2, 64);
    let session = backend.session().unwrap();
    let rate = session.project.comp(session.active_comp_id().unwrap()).unwrap().frame_rate;
    let start = rate.tick_of(i64::from(first)).seconds();
    exec(&mut backend, "layer.timing", json!({"layers":[clip],"in":start}));
    request.frame_rate = rate.as_f64();
    (backend, request)
}

#[test]
fn clips_appear_on_their_exact_frame_at_fractional_rates() {
    for frame_rate in [23.976, 24.0, 25.0, 29.97, 59.94, 60.0, 12.3] {
        let (mut backend, request) = rate_scene(frame_rate, 21);
        let session = backend.session().unwrap();
        let comp = session.project.comp(session.active_comp_id().unwrap()).unwrap();
        let start = comp.layers.iter().next().unwrap().in_point;
        let expected: Vec<bool> = request.frames.iter().map(|&frame| comp.frame_rate.tick_of(i64::from(frame)) >= start).collect();
        assert!(!expected[20] && expected[21], "{frame_rate}: scene");
        let (run, store) = (run(&mut backend, &request), store());
        assert_eq!(produce(&run, &store).1, Some(true));
        let shown: Vec<bool> = request.frames.iter().map(|&frame| pixels(&run, &store, frame)[0] == 255).collect();
        assert_eq!(shown, expected, "{frame_rate}");
        assert_eq!(run.jobs.len(), 2, "{frame_rate}");
    }
}

#[test]
fn long_ranges_at_fractional_rates_stay_on_their_frames() {
    let (mut backend, request) = rate_scene(23.976, 2);
    let source = run(&mut backend, &request).source;
    for frame in [0, 1, 999, MAX_FRAMES as u32 - 1] {
        let time = source.time_of(frame, request.frame_rate);
        assert_eq!(time, Tick::from_units(i64::from(frame) * 1001, 24_000));
        assert_eq!(time, Tick::from_seconds_f64(f64::from(frame) / request.frame_rate));
    }
}

#[test]
fn large_compositions_stay_within_the_output_limit() {
    for (width, height, expected) in [(3840, 2160, (1920, 1080)), (2160, 3840, (1080, 1920)), (64, 36, (64, 36)), (4000, 4000, (1440, 1440))] {
        let mut backend = Backend::headless(l8engine_host::session());
        exec(&mut backend, "comp.new", json!({"width":width,"height":height,"duration":1,"frameRate":10}));
        exec(&mut backend, "layer.newSolid", json!({"color":"#203040"}));
        let request = request(&mut backend, 0..1, MAX_SIDE);
        let (run, store) = (run(&mut backend, &request), store());
        assert_eq!((run.source.width, run.source.height), expected);
        assert_eq!(produce(&run, &store), (vec![0], Some(true)));
        assert_eq!(pixels(&run, &store, 0)[..4], [0x20, 0x30, 0x40, 255]);
    }
}

#[test]
fn keys_for_the_longest_range_are_fast() {
    let mut backend = Backend::headless(l8engine_host::session());
    exec(&mut backend, "comp.new", json!({"width":64,"height":36,"duration":1400,"frameRate":30}));
    for index in 0..50 {
        let layer = exec(&mut backend, "layer.newShape", json!({"kind":"rect","size":[12,12],"position":[20,18],"fill":"#ff0000"}))["layer"].as_u64().unwrap();
        exec(&mut backend, "prop.addKey", json!({"layer":layer,"path":"transform/position","time":0,"value":[index,18,0]}));
        exec(&mut backend, "prop.addKey", json!({"layer":layer,"path":"transform/position","time":1390,"value":[60,index,0]}));
        exec(&mut backend, "effect.apply", json!({"layers":[layer],"effect":"Gaussian Blur"}));
    }
    let request = request(&mut backend, 0..MAX_FRAMES as u32, 64);
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    let started = Instant::now();
    let run = PreviewRun::new(source, &request).unwrap();
    let elapsed = started.elapsed();
    println!("keys for {MAX_FRAMES} frames and 50 layers: {elapsed:?}");
    assert_eq!(run.jobs.len(), MAX_FRAMES);
    assert!(elapsed < Duration::from_secs(2), "{elapsed:?}");
}

#[test]
fn a_single_frame_range_works() {
    let (mut backend, ..) = scene();
    let mut request = request(&mut backend, 15..16, 64);
    request.first_frame = Some(15);
    let (run, store) = (run(&mut backend, &request), store());
    assert_eq!(produce(&run, &store), (vec![15], Some(true)));
    assert_eq!(run.plan(&store).0, vec![[15, 15]]);
}

#[test]
fn damaged_or_missing_frames_are_reported() {
    let (mut backend, ..) = scene();
    let request = request(&mut backend, 0..20, 64);
    let previews = Previews::default();
    previews.store.set(store()).ok().unwrap();
    let run = Arc::new(run(&mut backend, &request));
    previews.activate(run.clone(), 0, &SharedFrames::default()).unwrap();
    let read = |frame| previews.load(&SharedFrames::default(), "test", frame, None);
    assert!(read(0).unwrap_err().contains("noch gerendert"));
    assert!(read(99).unwrap_err().contains("gehört nicht"));
    previews.store().insert(run.keys[&0], &[1, 2, 3], &HashSet::new()).unwrap();
    assert!(read(0).unwrap_err().contains("beschädigt"));
    produce(&run, previews.store());
    assert_eq!(read(15).unwrap(), run.source.render(run.source.time_of(15, 10.0)));
}

#[test]
fn a_second_run_right_after_the_first_finishes_with_every_frame() {
    let mut backend = demo();
    let mut request = request(&mut backend, 0..60, 160);
    let probe = {
        let run = run(&mut backend, &request);
        pack_rgba(&run.source.render(Tick(0)), run.source.width).len() as u64
    };
    for budget in [1 << 30, probe * 90] {
        let previews = Previews::default();
        previews.store.set(FrameStore::with_budget(budget, probe * 4)).ok().unwrap();
        request.id = "first".into();
        let first = Arc::new(run(&mut backend, &request));
        request.id = "second".into();
        request.max_side = 158;
        let second = Arc::new(run(&mut backend, &request));
        request.max_side = 160;
        previews.activate(first.clone(), 0, &SharedFrames::default()).unwrap();
        let (replaced, ready) = std::sync::mpsc::channel();
        let handover = AtomicBool::new(false);
        std::thread::scope(|scope| {
            let old = scope.spawn(|| {
                first.produce(first.plan(previews.store()).1, previews.store(), &|_| {
                    if handover.swap(true, Ordering::Relaxed) {
                        return Ok(());
                    }
                    previews.activate(second.clone(), 0, &SharedFrames::default())?;
                    replaced.send(()).map_err(|error| error.to_string())
                })
            });
            ready.recv().unwrap();
            assert_eq!(produce(&second, previews.store()).1, Some(true));
            assert_eq!(old.join().unwrap(), Err(ENDED.into()));
        });
        assert_eq!(second.plan(previews.store()).0, vec![[0, 59]]);
        for frame in [0, 30, 59] {
            assert_eq!(pixels(&second, previews.store(), frame), second.source.render(second.source.time_of(frame, request.frame_rate)));
        }
    }
}

#[test]
fn frames_another_run_adds_or_drops_are_still_reported() {
    let mut backend = demo();
    let request = request(&mut backend, 0..20, 64);
    let (run, store) = (run(&mut backend, &request), store());
    let (cached, missing) = run.plan(&store);
    assert!(cached.is_empty());
    for frame in 0..10 {
        store.insert(run.keys[&frame], &pack_rgba(&run.source.render(run.source.time_of(frame, request.frame_rate)), run.source.width), &HashSet::new()).unwrap();
    }
    let cleared = AtomicBool::new(false);
    let seen = Mutex::new(HashSet::new());
    run.produce(missing, &store, &|progress| {
        if let PreviewProgress::Frames { frames } = progress {
            seen.lock().unwrap().extend(frames);
        }
        if cleared.swap(true, Ordering::Relaxed) { Ok(()) } else { store.clear() }
    })
    .unwrap();
    assert_eq!(seen.into_inner().unwrap(), (0..20).collect());
    assert_eq!(run.plan(&store).0, vec![[0, 19]]);
}

#[test]
fn an_old_run_cannot_write_into_the_slots_of_the_new_one() {
    let (mut backend, ..) = scene();
    let mut request = request(&mut backend, 0..20, 64);
    let previews = Previews::default();
    previews.store.set(store()).ok().unwrap();
    let bytes = 64 * 36 * 4;
    let shared = crate::preview_shared::tests::shared(bytes);
    let first = Arc::new(run(&mut backend, &request));
    previews.activate(first.clone(), 0, &shared).unwrap();
    produce(&first, previews.store());
    assert_eq!(previews.load(&shared, "test", 15, Some(0)).unwrap(), Vec::<u8>::new());
    let expected = first.source.render(first.source.time_of(15, 10.0));
    assert_eq!(crate::preview_shared::tests::read(&shared, 0, bytes), expected);
    request.id = "second".into();
    previews.activate(Arc::new(run(&mut backend, &request)), 0, &shared).unwrap();
    assert_eq!(previews.load(&shared, "test", 0, Some(0)).unwrap_err(), ENDED);
    assert_eq!(crate::preview_shared::tests::read(&shared, 0, bytes), expected);
    assert!(previews.load(&shared, "second", 0, Some(1)).is_err());
}

#[test]
fn stopping_ends_the_run_and_purging_also_empties_the_cache() {
    let (mut backend, ..) = scene();
    let request = request(&mut backend, 0..20, 64);
    let previews = Previews::default();
    previews.stop().unwrap();
    previews.purge().unwrap();
    previews.store.set(store()).ok().unwrap();
    for purge in [false, true] {
        let run = Arc::new(run(&mut backend, &request));
        previews.activate(run.clone(), previews.stops().unwrap(), &SharedFrames::default()).unwrap();
        produce(&run, previews.store());
        if purge { previews.purge() } else { previews.stop() }.unwrap();
        assert!(run.stopped() && previews.active("test").is_err());
        assert_eq!(run.plan(previews.store()).0.is_empty(), purge);
    }
}

#[test]
fn progress_ranges_merge_neighbours() {
    assert_eq!(ranges(vec![]), Vec::<[u32; 2]>::new());
    assert_eq!(ranges(vec![4, 0, 1, 2, 9, 8]), vec![[0, 2], [4, 4], [8, 9]]);
}
