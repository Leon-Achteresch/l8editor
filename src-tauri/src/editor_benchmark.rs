//! Explicit experiment: PNG filter CPU cost versus transfer size, with exact pixel checks.
#[test]
#[ignore = "native editor phase measurement"]
fn editor_phases() {
    use l8engine_automation::Backend;
    use serde_json::json;
    use std::{hint::black_box, time::Instant};
    let mut backend = Backend::headless(l8engine_host::session());
    backend.exec("file.openDemoProject", json!({})).unwrap();
    for command in [
        "l8.snapshot",
        "command.list",
        "shortcuts.list",
        "l8.editorState",
        "l8.frame",
    ] {
        let mut samples = vec![];
        for _ in 0..12 {
            let started = Instant::now();
            let params = if command == "shortcuts.list" {
                json!({"assigned":true})
            } else {
                json!({})
            };
            let result = super::dispatch(&mut backend, command, params).unwrap();
            black_box(serde_json::to_vec(&result).unwrap());
            samples.push(started.elapsed().as_secs_f64() * 1000.0);
        }
        samples.sort_by(f64::total_cmp);
        eprintln!(
            "EDITOR_PHASE command={command} median_ms={:.3} max_ms={:.3}",
            samples[6], samples[11]
        );
    }
}

#[test]
#[ignore = "editor PNG performance experiment"]
fn editor_png_filters() {
    use image::{
        ImageEncoder,
        codecs::png::{CompressionType, FilterType, PngEncoder},
    };
    use l8engine_automation::Backend;
    use l8engine_engine::time::Tick;
    use serde_json::json;
    use std::{hint::black_box, time::Instant};
    let mut backend = Backend::headless(l8engine_host::session());
    backend.exec("file.openDemoProject", json!({})).unwrap();
    let session = backend.session().unwrap();
    let comp = session.active_comp_id().unwrap();
    for side in [640, 960, 1920] {
        let (width, height, rgba) = session
            .render_rgba8(comp, Tick::from_seconds_f64(0.4), side)
            .unwrap();
        for filter in [
            FilterType::Adaptive,
            FilterType::NoFilter,
            FilterType::Sub,
            FilterType::Up,
        ] {
            let mut samples = vec![];
            let mut bytes = 0;
            for _ in 0..12 {
                let mut png = vec![];
                let start = Instant::now();
                PngEncoder::new_with_quality(&mut png, CompressionType::Fast, filter)
                    .write_image(&rgba, width, height, image::ExtendedColorType::Rgba8)
                    .unwrap();
                samples.push(start.elapsed().as_secs_f64() * 1000.0);
                bytes = png.len();
                assert_eq!(
                    image::load_from_memory(&png).unwrap().to_rgba8().as_raw(),
                    &rgba
                );
                black_box(png);
            }
            samples.sort_by(f64::total_cmp);
            eprintln!(
                "EDITOR_PNG side={side} filter={filter:?} median_ms={:.3} max_ms={:.3} bytes={bytes}",
                samples[6], samples[11]
            );
        }
    }
}
