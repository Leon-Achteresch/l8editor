//! Reproducible native preview measurements; run explicitly with --ignored --nocapture.
use l8engine_automation::Backend;
use l8engine_engine::time::Tick;
use serde_json::json;
use std::{hint::black_box, time::Instant};

#[test]
#[ignore = "native preview performance measurement"]
fn preview_throughput() {
    let mut backend = Backend::headless(l8engine_host::session());
    backend.exec("file.openDemoProject", json!({})).unwrap();
    let count = 12;
    for side in [320, 640] {
        backend.session().unwrap().layer_cache.clear();
        let start = Instant::now();
        for index in 0..count {
            black_box(
                backend
                    .render(None, Some(index as f64 / 30.0), side)
                    .unwrap(),
            );
        }
        let legacy = start.elapsed();
        backend.session().unwrap().layer_cache.clear();
        let session = backend.session().unwrap();
        let comp = session.active_comp_id().unwrap();
        let start = Instant::now();
        for index in 0..count {
            black_box(
                session
                    .render_rgba8(comp, Tick::from_seconds_f64(index as f64 / 30.0), side)
                    .unwrap(),
            );
        }
        let raw = start.elapsed();
        eprintln!(
            "PREVIEW demo side={side} frames={count} png={legacy:?} raw={raw:?} speedup={:.2}",
            legacy.as_secs_f64() / raw.as_secs_f64()
        );
        let request = crate::preview::PreviewRequest {
            id: "benchmark".into(),
            comp: comp.0,
            frames: (0..count).collect(),
            frame_rate: 30.0,
            max_side: side,
        };
        let source = crate::preview::PreviewSource::capture(session, &request).unwrap();
        session.layer_cache.clear();
        let start = Instant::now();
        source
            .produce(
                &request,
                &std::sync::atomic::AtomicBool::new(false),
                |packet| {
                    black_box(packet);
                    Ok(())
                },
            )
            .unwrap();
        eprintln!(
            "PREVIEW demo side={side} native_packets={:?}",
            start.elapsed()
        );
        for threads in [1, 2, 4] {
            let pool = rayon::ThreadPoolBuilder::new()
                .num_threads(threads)
                .build()
                .unwrap();
            session.layer_cache.clear();
            let start = Instant::now();
            pool.install(|| {
                for index in 0..count {
                    black_box(
                        session
                            .render_rgba8(comp, Tick::from_seconds_f64(index as f64 / 30.0), side)
                            .unwrap(),
                    );
                }
            });
            let elapsed = start.elapsed();
            eprintln!(
                "PREVIEW demo side={side} threads={threads} raw={elapsed:?} speedup={:.2}",
                legacy.as_secs_f64() / elapsed.as_secs_f64()
            );
        }
        let timings = std::sync::Mutex::new(vec![]);
        let mut renderer = session.renderer(l8engine_engine::render::RenderOpts {
            scale: side as f64 / 1920.0,
            ..Default::default()
        });
        renderer.profile = Some(&timings);
        let start = Instant::now();
        let image = renderer.comp_frame(comp, Tick::from_seconds_f64(0.3));
        let render = start.elapsed();
        let start = Instant::now();
        black_box(image.to_rgba8_over([0.0; 3]));
        eprintln!(
            "PREVIEW profile side={side} render={render:?} convert={:?} layers={:?}",
            start.elapsed(),
            timings.into_inner().unwrap()
        );
    }
}
