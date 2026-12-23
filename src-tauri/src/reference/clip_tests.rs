use l8engine_automation::Backend;
use serde_json::json;
use std::path::PathBuf;

pub struct TestClip {
    pub folder: tempfile::TempDir,
    pub path: PathBuf,
}

pub fn sliding_square(width: u32, height: u32, seconds: f64, format: &str) -> TestClip {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join(format!("Vorlage ü.{}", if format == "h264" { "mp4" } else { format }));
    let mut backend = Backend::headless(l8engine_host::session());
    let mut run = |command: &str, input| backend.exec(command, input).unwrap();
    run("comp.new", json!({"name": "Vorlage", "width": width, "height": height, "duration": seconds, "frameRate": 30}));
    run("layer.newSolid", json!({"color": "#ffffff"}));
    run("layer.newSolid", json!({"color": "#e61a1a", "width": width / 4, "height": height / 4}));
    let (from, to) = (f64::from(width) * 0.2, f64::from(width) * 0.8);
    let middle = f64::from(height) / 2.0;
    run("prop.addKey", json!({"path": "transform/position", "value": [from, middle], "time": seconds * 0.3}));
    run("prop.addKey", json!({"path": "transform/position", "value": [to, middle], "time": seconds * 0.6}));
    run("renderQueue.export", json!({"outputs": [{"format": format, "output": path.to_string_lossy()}], "wait": true}));
    assert!(path.is_file());
    TestClip { folder, path }
}
