use super::*;
use l8engine_automation::Backend;
use serde_json::json;

fn setup() -> (Backend, PreviewRequest) {
    let mut backend = Backend::headless(l8engine_host::session());
    let comp = backend
        .exec(
            "comp.new",
            json!({"width":64,"height":36,"duration":2,"frameRate":30}),
        )
        .unwrap();
    backend
        .exec("layer.newSolid", json!({"color":"#ff8000"}))
        .unwrap();
    let request = PreviewRequest {
        id: "test".into(),
        comp: comp["comp"].as_u64().unwrap(),
        frames: vec![0, 1, 2],
        frame_rate: 30.0,
        max_side: 64,
    };
    (backend, request)
}

#[test]
fn native_packets_match_legacy_png_pixels_without_touching_editor_state() {
    let (mut backend, request) = setup();
    backend.exec("time.set", json!({"frame":15})).unwrap();
    let before = backend.exec("project.summary", json!({})).unwrap();
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    let mut packets = vec![];
    source
        .produce(&request, &AtomicBool::new(false), |packet| {
            packets.push(packet);
            Ok(())
        })
        .unwrap();
    let mut decoded = HashMap::<u32, Vec<u8>>::new();
    for (&index, packet) in request.frames.iter().zip(packets) {
        let legacy = backend
            .render(
                None,
                Some(index as f64 / request.frame_rate),
                request.max_side,
            )
            .unwrap();
        let rgba = image::load_from_memory(&legacy.png).unwrap().to_rgba8();
        let word = |offset| u32::from_le_bytes(packet[offset..offset + 4].try_into().unwrap());
        assert_eq!(word(4), index);
        let pixels = if word(0) == REFERENCE_MAGIC {
            assert_eq!(packet.len(), 16);
            decoded.get(&word(8)).unwrap().clone()
        } else {
            assert_eq!((word(0), word(8), word(12)), (PACKET_MAGIC, 64, 36));
            packet[16..].to_vec()
        };
        assert_eq!(&pixels, rgba.as_raw());
        decoded.insert(index, pixels);
    }
    assert_eq!(backend.exec("project.summary", json!({})).unwrap(), before);
}

#[test]
fn reuses_identical_pixels_but_keeps_layer_in_and_out_boundaries() {
    let (mut backend, request) = setup();
    backend
        .exec("layer.timing", json!({"out":1.0 / 30.0}))
        .unwrap();
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    let mut packets = vec![];
    source
        .produce(&request, &AtomicBool::new(false), |packet| {
            packets.push(packet);
            Ok(())
        })
        .unwrap();
    let magic = |packet: &[u8]| u32::from_le_bytes(packet[..4].try_into().unwrap());
    assert_eq!(
        packets.iter().map(|p| magic(p)).collect::<Vec<_>>(),
        [PACKET_MAGIC, PACKET_MAGIC, REFERENCE_MAGIC]
    );
    assert_ne!(&packets[0][16..], &packets[1][16..]);
    assert_eq!(u32::from_le_bytes(packets[2][8..12].try_into().unwrap()), 1);
}

#[test]
fn animation_and_effects_are_never_mistaken_for_constant_frames() {
    for effect in [false, true] {
        let (mut backend, request) = setup();
        if effect {
            backend
                .exec("effect.apply", json!({"effect":"ec.blur.gaussian"}))
                .unwrap();
        } else {
            backend
                .exec(
                    "prop.addKey",
                    json!({"path":"transform/opacity","time":0,"value":0}),
                )
                .unwrap();
            backend
                .exec(
                    "prop.addKey",
                    json!({"path":"transform/opacity","time":1,"value":100}),
                )
                .unwrap();
        }
        let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
        source
            .produce(&request, &AtomicBool::new(false), |packet| {
                assert_eq!(
                    u32::from_le_bytes(packet[..4].try_into().unwrap()),
                    PACKET_MAGIC
                );
                Ok(())
            })
            .unwrap();
    }
}

#[test]
fn static_text_is_reused_but_text_animators_disable_whole_frame_reuse() {
    let (mut backend, request) = setup();
    backend
        .exec("layer.newText", json!({"text":"Preview"}))
        .unwrap();
    let session = backend.session().unwrap();
    assert!(crate::preview_reuse::reusable_comp(
        &session.project,
        ItemId(request.comp)
    ));
    backend
        .exec("layer.addTextAnimator", json!({"properties":["opacity"]}))
        .unwrap();
    let session = backend.session().unwrap();
    assert!(!crate::preview_reuse::reusable_comp(
        &session.project,
        ItemId(request.comp)
    ));
}

#[test]
fn captures_a_stable_snapshot_while_the_editor_remains_editable() {
    let (mut backend, request) = setup();
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    let before = source.render(0, 30.0);
    backend
        .exec("layer.newSolid", json!({"color":"#0000ff"}))
        .unwrap();
    assert_eq!(source.render(0, 30.0), before);
    let updated = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    assert_ne!(updated.render(0, 30.0), before);
}

#[test]
fn animated_demo_pixels_match_the_reference_renderer_at_distant_times() {
    let mut backend = Backend::headless(l8engine_host::session());
    backend.exec("file.openDemoProject", json!({})).unwrap();
    let comp = backend.session().unwrap().active_comp_id().unwrap().0;
    let request = PreviewRequest {
        id: "demo".into(),
        comp,
        frames: vec![0, 15, 60, 150, 270],
        frame_rate: 30.0,
        max_side: 160,
    };
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    let mut previous = None;
    let mut changes = 0;
    for &frame in &request.frames {
        let (width, height, rgba) = source.render(frame, request.frame_rate);
        let legacy = backend
            .render(
                None,
                Some(frame as f64 / request.frame_rate),
                request.max_side,
            )
            .unwrap();
        assert_eq!((width, height), (legacy.width, legacy.height));
        assert_eq!(
            rgba,
            image::load_from_memory(&legacy.png)
                .unwrap()
                .to_rgba8()
                .into_raw()
        );
        changes += usize::from(previous.as_ref().is_some_and(|pixels| *pixels != rgba));
        previous = Some(rgba);
    }
    assert!(changes > 0, "fixture must exercise changing frames");
}

#[test]
fn produces_all_frames_without_frontend_acknowledgements() {
    let (mut backend, request) = setup();
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    let (send, receive) = std::sync::mpsc::channel();
    let worker = std::thread::spawn(move || {
        source
            .produce(&request, &AtomicBool::new(false), |packet| {
                send.send(packet).map_err(|e| e.to_string())
            })
            .unwrap();
    });
    // No callbacks, animation frames, timer ticks or acknowledgements drive this worker.
    worker.join().unwrap();
    assert_eq!(receive.into_iter().count(), 3);
}

#[test]
fn respects_cancellation_before_and_between_frames_and_reports_send_errors() {
    let (mut backend, request) = setup();
    let source = PreviewSource::capture(backend.session().unwrap(), &request).unwrap();
    source
        .produce(&request, &AtomicBool::new(true), |_| {
            panic!("cancelled render sent a frame")
        })
        .unwrap();
    let cancelled = AtomicBool::new(false);
    let mut sent = 0;
    source
        .produce(&request, &cancelled, |_| {
            sent += 1;
            cancelled.store(true, Ordering::Relaxed);
            Ok(())
        })
        .unwrap();
    assert_eq!(sent, 1);
    assert_eq!(
        source.produce(&request, &AtomicBool::new(false), |_| Err("closed".into())),
        Err("closed".into())
    );
}

#[test]
fn rejects_invalid_requests_and_over_budget_buffers() {
    let (mut backend, request) = setup();
    for patch in [
        json!({"frames":[]}),
        json!({"frames":[1,1]}),
        json!({"frames":[2,1]}),
        json!({"frames":[-1]}),
        json!({"maxSide":0}),
        json!({"maxSide":961}),
        json!({"frameRate":0}),
        json!({"frameRate":-1}),
    ] {
        let mut value =
            json!({"id":"test","comp":request.comp,"frames":[0,1,2],"frameRate":30,"maxSide":64});
        value
            .as_object_mut()
            .unwrap()
            .extend(patch.as_object().unwrap().clone());
        let valid = serde_json::from_value::<PreviewRequest>(value)
            .ok()
            .is_some_and(|r| r.validate().is_ok());
        assert!(!valid, "accepted {patch}");
    }
    let large_comp = backend.exec("comp.new", json!({"width":640,"height":360,"duration":1000})).unwrap();
    let over_budget = PreviewRequest {
        comp: large_comp["comp"].as_u64().unwrap(),
        max_side: 640,
        frames: (0..MAX_FRAMES as u32).collect(),
        ..request.clone()
    };
    assert!(PreviewSource::capture(backend.session().unwrap(), &over_budget).is_err());
    let wrong_comp = PreviewRequest {
        comp: u64::MAX,
        ..request
    };
    assert!(PreviewSource::capture(backend.session().unwrap(), &wrong_comp).is_err());
}

#[test]
fn superseding_and_late_cancellations_do_not_cancel_the_new_job() {
    let jobs = PreviewJobs::default();
    let first = jobs.start("first").unwrap();
    let second = jobs.start("second").unwrap();
    assert!(first.load(Ordering::Relaxed));
    jobs.cancel("first").unwrap();
    assert!(!second.load(Ordering::Relaxed));
    jobs.cancel("second").unwrap();
    assert!(second.load(Ordering::Relaxed));
}

#[test]
fn cancellation_can_arrive_before_start_and_old_completion_keeps_new_work_alive() {
    let jobs = PreviewJobs::default();
    jobs.cancel("cancelled-before-start").unwrap();
    assert!(
        jobs.start("cancelled-before-start")
            .unwrap()
            .load(Ordering::Relaxed)
    );
    let current = jobs.start("current").unwrap();
    jobs.finish("old").unwrap();
    assert!(!current.load(Ordering::Relaxed));
    jobs.cancel("current").unwrap();
    assert!(current.load(Ordering::Relaxed));
}
