use super::*;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

struct OutputFolder(PathBuf);
impl OutputFolder {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("l8-export-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&path).unwrap();
        Self(path)
    }
    fn path(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().to_string()
    }
}
impl Drop for OutputFolder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn backend() -> Backend {
    let mut b = Backend::headless(l8engine_host::session());
    b.exec(
        "comp.new",
        json!({"name":"Child", "width":64,"height":36,"duration":0.1,"frameRate":30}),
    )
    .unwrap();
    b.exec("layer.newSolid", json!({"color":"#ff0000"}))
        .unwrap();
    b.exec(
        "prop.addKey",
        json!({"path":"transform/opacity","value":0,"time":0}),
    )
    .unwrap();
    b.exec(
        "prop.addKey",
        json!({"path":"transform/opacity","value":100,"time":2.0/30.0}),
    )
    .unwrap();
    let child = b.exec("comp.info", json!({})).unwrap()["id"].clone();
    b.exec(
        "comp.new",
        json!({"name":"Entire composition", "width":64,"height":36,"duration":0.1,"frameRate":30}),
    )
    .unwrap();
    b.exec("layer.addItem", json!({"item":child})).unwrap();
    b.exec("comp.workArea", json!({"start":0,"end":1.0/30.0}))
        .unwrap();
    b
}

fn wait(b: &mut Backend) -> Value {
    let deadline = Instant::now() + Duration::from_secs(20);
    loop {
        let list = b
            .exec("renderQueue.list", json!({"summary": true}))
            .unwrap();
        if list["rendering"] == false {
            return list;
        }
        assert!(Instant::now() < deadline, "export timed out: {list}");
        std::thread::sleep(Duration::from_millis(5));
    }
}

#[test]
fn full_nested_composition_exports_fourteen_formats_and_preserves_alpha() {
    let folder = OutputFolder::new("Grüße & formats");
    let mut b = backend();
    let formats = [
        ("h264", "mp4"),
        ("hevc", "mp4"),
        ("av1", "mp4"),
        ("prores", "mov"),
        ("webm", "webm"),
        ("uncompressed", "mov"),
        ("gif", "gif"),
        ("png", "png"),
        ("jpeg", "jpg"),
        ("tiff", "tif"),
        ("exr", "exr"),
        ("tga", "tga"),
        ("wav", "wav"),
        ("aiff", "aif"),
    ];
    let outputs: Vec<_> = formats.iter().map(|(format, ext)| json!({"format":format,"output":folder.path(&format!("film_{format}.{ext}")),
        "channels":if ["png", "tiff", "exr", "tga", "prores", "webm", "uncompressed"].contains(format) { "rgba" } else { "rgb" },
        "proresProfile":"4444", "audio":"on"})).collect();
    b.exec("renderQueue.export", json!({"outputs":outputs,"wait":true}))
        .unwrap();
    let list = b.exec("renderQueue.list", json!({})).unwrap();
    assert_eq!(list["items"][0]["status"], "Done", "{list}");
    assert_eq!(
        list["items"][0]["frames"], 3,
        "must render beyond the one-frame work area"
    );
    assert_eq!(list["items"][0]["outputModules"], 14);
    for (format, ext) in formats {
        let path = if ["png", "jpeg", "tiff", "exr", "tga"].contains(&format) {
            folder.path(&format!("film_{format}_00002.{ext}"))
        } else {
            folder.path(&format!("film_{format}.{ext}"))
        };
        assert!(
            std::fs::metadata(&path)
                .unwrap_or_else(|e| panic!("{path}: {e}"))
                .len()
                > 20
        );
    }
    let first = image::open(folder.path("film_png_00000.png"))
        .unwrap()
        .to_rgba8();
    let last = image::open(folder.path("film_png_00002.png"))
        .unwrap()
        .to_rgba8();
    assert_eq!(first.dimensions(), (64, 36));
    assert_eq!(first.get_pixel(32, 18).0[3], 0);
    assert_eq!(last.get_pixel(32, 18).0, [255, 0, 0, 255]);
    b.exec(
        "file.import",
        json!({"paths":[folder.path("film_h264.mp4")],"newComp":true}),
    )
    .unwrap();
    let decoded = b.render(None, Some(2.0 / 30.0), 64).unwrap();
    let image = image::load_from_memory(&decoded.png).unwrap().to_rgba8();
    assert!(
        image.get_pixel(32, 18).0[0] > 200,
        "last animated frame must be encoded"
    );
}

#[test]
fn export_is_async_and_does_not_render_older_queue_items() {
    let folder = OutputFolder::new("async");
    let mut b = backend();
    b.exec(
        "renderQueue.add",
        json!({"output":folder.path("older.mp4")}),
    )
    .unwrap();
    let result = b.exec("renderQueue.export", json!({"outputs":[
        {"format":"png","output":folder.path("frames.png")}, {"format":"h264","output":folder.path("video.mp4")}
    ]})).unwrap();
    assert!(result["item"].is_number());
    // Session queries remain available while rendering.
    assert!(b.exec("project.summary", json!({})).is_ok());
    let list = wait(&mut b);
    assert_eq!(list["items"][0]["status"], "Queued");
    assert_eq!(list["items"][1]["status"], "Done", "{list}");
    assert!(!Path::new(&folder.path("older.mp4")).exists());
}

#[test]
fn several_exports_run_one_after_the_other_and_are_all_or_nothing() {
    let folder = OutputFolder::new("jobs");
    let mut b = backend();
    let comp = b.exec("project.summary", json!({})).unwrap()["activeComp"].clone();
    let job = |name: &str| json!({"comp":comp,"outputs":[{"format":"h264","output":folder.path(name)}]});
    for jobs in [
        json!([]),
        json!([job("a.mp4"), {"comp":comp,"outputs":[]}]),
        json!([job("same.mp4"), job("same.mp4")]),
    ] {
        assert!(b.exec("renderQueue.export", json!({"jobs":jobs})).is_err());
        let list = b.exec("renderQueue.list", json!({})).unwrap();
        assert_eq!(list["items"].as_array().unwrap().len(), 0);
    }
    let result = b
        .exec("renderQueue.export", json!({"jobs":[job("one.mp4"), job("two.mp4")]}))
        .unwrap();
    assert_eq!(result["items"].as_array().unwrap().len(), 2);
    let list = wait(&mut b);
    for (index, name) in ["one.mp4", "two.mp4"].into_iter().enumerate() {
        assert_eq!(list["items"][index]["status"], "Done", "{list}");
        assert!(Path::new(&folder.path(name)).is_file());
    }
}

#[test]
fn export_validation_is_atomic_and_failures_are_reported() {
    let folder = OutputFolder::new("validation");
    let mut b = backend();
    for request in [
        json!({"outputs":[]}),
        json!({"outputs":[{"format":"h264","output":folder.path("ok.mp4")},{"format":"bogus","output":folder.path("bad.mp4")}]}),
        json!({"outputs":[{"format":"h264","output":""}]}),
        json!({"settings":{"timeSpan":"custom","start":-1,"end":0.1},"outputs":[{"format":"png","output":folder.path("bad.png")}]}),
        json!({"outputs":[{"format":"h264","output":folder.path("same.mp4")},{"format":"hevc","output":folder.path("same.mp4")}]}),
    ] {
        assert!(b.exec("renderQueue.export", request).is_err());
        assert_eq!(
            b.exec("renderQueue.list", json!({})).unwrap()["items"]
                .as_array()
                .unwrap()
                .len(),
            0
        );
    }
    let file = folder.path("not-a-directory");
    std::fs::write(&file, b"preserve").unwrap();
    b.exec(
        "renderQueue.export",
        json!({"outputs":[{"format":"h264","output":format!("{file}/video.mp4")}],"wait":true}),
    )
    .unwrap();
    let list = b.exec("renderQueue.list", json!({})).unwrap();
    assert!(list["items"][0]["status"]["Failed"].is_string(), "{list}");
    assert_eq!(std::fs::read(file).unwrap(), b"preserve");
}

#[test]
fn custom_range_resolution_and_fractional_rate_are_applied_to_every_output() {
    let folder = OutputFolder::new("custom");
    let mut b = backend();
    b.exec("renderQueue.export", json!({"wait":true,
        "settings":{"timeSpan":"custom","start":0,"end":0.1,"resolution":"half","frameRate":29.97},
        "outputs":[{"format":"png","output":folder.path("half.png")},{"format":"h264","output":folder.path("half.mp4")}]
    })).unwrap();
    let list = b.exec("renderQueue.list", json!({})).unwrap();
    assert_eq!(list["items"][0]["status"], "Done", "{list}");
    assert_eq!(
        image::open(folder.path("half_00000.png"))
            .unwrap()
            .to_rgba8()
            .dimensions(),
        (32, 18)
    );
}

#[test]
fn simultaneous_outputs_overlap_but_never_exceed_two_and_can_be_stopped() {
    use l8engine_engine::project::render_queue::OutputFormat;
    use l8engine_engine::{ExportJob, ExportResult, Exporter};
    use std::sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    };
    #[derive(Default)]
    struct Probe {
        active: AtomicUsize,
        peak: AtomicUsize,
        completed: AtomicUsize,
    }
    impl Exporter for Probe {
        fn formats(&self) -> Vec<OutputFormat> {
            OutputFormat::ALL.to_vec()
        }
        fn export(
            &self,
            job: &ExportJob,
            progress: &mut dyn FnMut(u64, u64) -> bool,
        ) -> Result<ExportResult, String> {
            let active = self.active.fetch_add(1, Ordering::SeqCst) + 1;
            self.peak.fetch_max(active, Ordering::SeqCst);
            let mut result = Ok(ExportResult {
                path: job.path.into(),
                ..Default::default()
            });
            for frame in 0..12 {
                if !progress(frame, 12) {
                    result = Err("cancelled".into());
                    break;
                }
                std::thread::sleep(Duration::from_millis(2));
            }
            self.active.fetch_sub(1, Ordering::SeqCst);
            self.completed.fetch_add(1, Ordering::SeqCst);
            result
        }
    }
    let folder = OutputFolder::new("parallel-probe");
    let probe = Arc::new(Probe::default());
    let mut session = l8engine_host::session();
    session.exporter = Some(probe.clone());
    let mut b = Backend::headless(session);
    b.exec(
        "comp.new",
        json!({"width":64,"height":36,"duration":1,"frameRate":30}),
    )
    .unwrap();
    let outputs: Vec<_> = (0..4)
        .map(|i| json!({"format":"h264", "output":folder.path(&format!("{i}.mp4"))}))
        .collect();
    b.exec("renderQueue.export", json!({"wait":true,"outputs":outputs}))
        .unwrap();
    assert_eq!(
        probe.peak.load(Ordering::SeqCst),
        2,
        "encoders must overlap, with bounded concurrency"
    );
    assert_eq!(probe.completed.load(Ordering::SeqCst), 4);
    assert_eq!(probe.active.load(Ordering::SeqCst), 0);
    b.exec("renderQueue.export", json!({"outputs":outputs}))
        .unwrap();
    b.exec("renderQueue.stop", json!({})).unwrap();
    let list = wait(&mut b);
    assert_eq!(list["items"][1]["status"], "UserStopped", "{list}");
    assert_eq!(
        probe.active.load(Ordering::SeqCst),
        0,
        "all encoders must finish before stop is reported"
    );
}

#[test]
#[ignore = "manual timing experiment"]
fn measure_multi_format_export() {
    let folder = OutputFolder::new("timing");
    let mut b = Backend::headless(l8engine_host::session());
    b.exec(
        "comp.new",
        json!({"width":640,"height":360,"duration":0.5,"frameRate":30}),
    )
    .unwrap();
    for color in ["#fa3456", "#2255ff", "#33cc99"] {
        b.exec("layer.newSolid", json!({"color":color})).unwrap();
        b.exec("effect.apply", json!({"effect":"ec.blur.gaussian"}))
            .unwrap();
        b.exec(
            "prop.set",
            json!({"path":"effects/#1/blurriness", "value":12}),
        )
        .unwrap();
        b.exec(
            "prop.addKey",
            json!({"path":"transform/opacity", "value":20,"time":0}),
        )
        .unwrap();
        b.exec(
            "prop.addKey",
            json!({"path":"transform/opacity", "value":80,"time":0.5}),
        )
        .unwrap();
    }
    let formats = [("h264", "mp4"), ("prores", "mov"), ("png", "png")];
    // Alternate the order to reduce warm-cache and thermal bias.
    for round in 0..4 {
        for parallel in if round % 2 == 0 {
            [false, true]
        } else {
            [true, false]
        } {
            let start = Instant::now();
            if parallel {
                let outputs: Vec<_> = formats.iter().map(|(format, ext)| json!({"format":format,"output":folder.path(&format!("{round}_parallel_{format}.{ext}"))})).collect();
                b.exec("renderQueue.export", json!({"outputs":outputs,"wait":true}))
                    .unwrap();
            } else {
                for (format, ext) in formats {
                    b.exec("renderQueue.add", json!({"format":format,"timeSpan":"comp","output":folder.path(&format!("{round}_serial_{format}.{ext}"))})).unwrap();
                }
                b.exec("renderQueue.render", json!({"wait":true})).unwrap();
            }
            let list = b.exec("renderQueue.list", json!({})).unwrap();
            assert!(
                list["items"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .all(|item| item["status"] == "Done"),
                "{list}"
            );
            println!(
                "EXPORT_TIMING round={round} parallel={parallel} seconds={:.4}",
                start.elapsed().as_secs_f64()
            );
        }
    }
}

#[test]
fn project_version_templates_preview_round_trip_undo_and_render_without_rewriting_legacy_names() {
    let directory = tempfile::tempdir().unwrap();
    let project_path = directory.path().join("Film_v003.ecproj");
    let mut b = Backend::headless(l8engine_host::session());
    b.exec(
        "comp.new",
        json!({"name":"Intro","width":64,"height":36,"duration":0.1,"frameRate":30}),
    )
    .unwrap();
    b.exec("file.save", json!({"path":project_path})).unwrap();
    let added = b.exec("renderQueue.add", json!({"format":"png"})).unwrap();
    let id = added["item"].clone();
    let original = added["output"]["output"].clone();
    let template = "[projectBaseName]_[compName]_v[projectVersion]_[##].[fileExtension]";
    let changed = b
        .exec("renderQueue.setOutput", json!({"item":id,"path":template}))
        .unwrap();
    assert_eq!(changed["output"]["output"], template);
    assert_eq!(
        changed["outputPath"],
        json!(directory.path().join("Film_Intro_v003_[##].png"))
    );
    b.exec("edit.undo", json!({})).unwrap();
    assert_eq!(
        b.exec("renderQueue.list", json!({})).unwrap()["items"][0]["output"]["output"],
        original
    );
    let legacy = "[projectName]_[compName].[fileExtension]";
    let old = b
        .exec("renderQueue.setOutput", json!({"item":id,"path":legacy}))
        .unwrap();
    assert_eq!(old["output"]["output"], legacy);
    assert_eq!(
        old["outputPath"],
        json!(directory.path().join("Film_v003_Intro.png"))
    );
    b.exec("renderQueue.setOutput", json!({"item":id,"path":template}))
        .unwrap();
    b.exec("file.save", json!({})).unwrap();
    b.exec("file.newProject", json!({})).unwrap();
    b.exec("file.open", json!({"path":project_path})).unwrap();
    let reopened = b.exec("renderQueue.list", json!({})).unwrap();
    assert_eq!(reopened["items"][0]["output"]["output"], template);
    assert_eq!(reopened["items"][0]["outputPath"], changed["outputPath"]);
    b.exec("renderQueue.render", json!({"wait":true})).unwrap();
    assert_eq!(
        b.exec("renderQueue.list", json!({})).unwrap()["items"][0]["status"],
        "Done"
    );
    for frame in 0..3 {
        assert!(
            directory
                .path()
                .join(format!("Film_Intro_v003_{frame:02}.png"))
                .is_file()
        );
    }
    b.exec(
        "file.saveAs",
        json!({"path":directory.path().join("Film 4.ecproj")}),
    )
    .unwrap();
    let incremented = b.exec("renderQueue.list", json!({})).unwrap();
    assert_eq!(incremented["items"][0]["output"]["output"], template);
    assert_eq!(
        incremented["items"][0]["outputPath"],
        json!(directory.path().join("Film_Intro_v4_[##].png"))
    );
}

#[test]
fn project_version_templates_reject_missing_values_before_edit_and_render() {
    let directory = tempfile::tempdir().unwrap();
    let mut b = Backend::headless(l8engine_host::session());
    b.exec(
        "comp.new",
        json!({"name":"Intro","width":64,"height":36,"duration":0.1,"frameRate":30}),
    )
    .unwrap();
    b.exec("renderQueue.add", json!({"format":"png"})).unwrap();
    let template = "[projectBaseName]_[compName]_[projectVersion]_[##].png";
    let before = b.exec("renderQueue.list", json!({})).unwrap();
    let error = b
        .exec("renderQueue.setOutput", json!({"index":1,"path":template}))
        .unwrap_err()
        .to_string();
    assert!(error.contains("[projectVersion]"));
    assert_eq!(
        b.exec("renderQueue.list", json!({})).unwrap()["items"],
        before["items"]
    );
    for name in ["Film_vx.ecproj", "Film.ecproj"] {
        b.exec("file.saveAs", json!({"path":directory.path().join(name)}))
            .unwrap();
        assert!(
            b.exec("renderQueue.setOutput", json!({"index":1,"path":template}))
                .is_err()
        );
    }
    // A portable template can also arrive through a saved module/project; rendering
    // must validate independently instead of writing a literal or empty version.
    b.exec(
        "renderQueue.setOutputModule",
        json!({"index":1,"output":template}),
    )
    .unwrap();
    let error = b
        .exec("renderQueue.render", json!({"wait":true}))
        .unwrap_err()
        .to_string();
    assert!(error.contains("[projectVersion]"), "{error}");
    assert!(!directory.path().join("Film_Intro__[##].png").exists());
    assert!(!directory.path().join(template).exists());
}
