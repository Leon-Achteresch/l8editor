use super::*;
use crate::ai::turn_log::TurnEvent;
use crate::studio::lab::Lab;
use crate::studio::turn::Approval;

fn lab() -> Lab {
    let lab = Lab::new();
    lab.comp("Mein Film: Teil 1", 320, 568, 1.0);
    lab.call("layer.newText", json!({"text": "Hallo", "size": 60}));
    lab
}

#[test]
fn an_export_lands_beside_the_project_and_never_replaces_one() {
    let lab = lab();
    let first: Value = serde_json::from_str(&lab.tool("export_video", json!({})).unwrap().text).unwrap();
    let path = Path::new(first["path"].as_str().unwrap()).to_path_buf();
    assert!(path.ends_with("Export/Mein Film Teil 1.mp4") && path.starts_with(lab.videos.path()), "{path:?}");
    assert_eq!((first["width"].as_u64(), first["height"].as_u64()), (Some(320), Some(568)));
    assert!((first["seconds"].as_f64().unwrap() - 1.0).abs() < 0.1 && first["bytes"].as_u64().unwrap() > 500);
    let before = std::fs::read(&path).unwrap();
    let second: Value = serde_json::from_str(&lab.tool("export_video", json!({"quality": "high"})).unwrap().text).unwrap();
    assert!(second["path"].as_str().unwrap().ends_with("Mein Film Teil 1 2.mp4"));
    assert_eq!(std::fs::read(&path).unwrap(), before);
    assert!(lab.asked.lock().unwrap().is_empty());
}

#[test]
fn names_stay_inside_the_export_folder() {
    let lab = lab();
    let made: Value = serde_json::from_str(&lab.tool("export_video", json!({"name": "../../Windows/CON"})).unwrap().text).unwrap();
    let path = Path::new(made["path"].as_str().unwrap()).to_path_buf();
    assert_eq!(path.parent().unwrap(), lab.videos.path().join(FOLDER));
}

#[test]
fn asking_first_can_be_declined() {
    let mut lab = lab();
    lab.turn.approval = Approval::Ask;
    lab.approve = Some(false);
    assert_eq!(lab.tool("export_video", json!({"name": "Film"})).unwrap_err(), crate::ai::agent::DECLINED);
    let asked = lab.asked.lock().unwrap().clone();
    assert_eq!((asked[0].tool.as_str(), asked[0].expires_in_ms), ("export_video", 540_000));
    assert!(!lab.videos.path().join(FOLDER).join("Film.mp4").exists());
    lab.approve = Some(true);
    lab.tool("export_video", json!({"name": "Film"})).unwrap();
    assert!(lab.videos.path().join(FOLDER).join("Film.mp4").is_file());
}

#[test]
fn an_empty_or_unsaved_project_is_explained() {
    let lab = Lab::new();
    assert!(lab.tool("export_video", json!({})).is_err());
    lab.comp("Leer", 320, 180, 1.0);
    assert_eq!(lab.tool("export_video", json!({})).unwrap_err(), EMPTY);
}

#[test]
fn stopping_leaves_no_half_file_and_progress_is_reported() {
    let lab = Lab::new();
    lab.comp("Lang", 1920, 1080, 60.0);
    lab.call("layer.newText", json!({"text": "Lang", "size": 200}));
    lab.host(async |host| {
        let input = json!({"name": "Halb"});
        let work = crate::ai::agent::ToolHost::run(host, "export_video", &input);
        assert!(tokio::time::timeout(std::time::Duration::from_secs(4), work).await.is_err(), "the export should still run");
    });
    assert!(lab.events.lock().unwrap().iter().any(|event| matches!(event, TurnEvent::Progress { text, share } if text.contains("exportiert") && *share < 1.0)));
    let ended = (0..120).any(|_| {
        std::thread::sleep(std::time::Duration::from_millis(250));
        let left = std::fs::read_dir(lab.videos.path().join(FOLDER)).unwrap().count();
        left == 0 && lab.call("renderQueue.list", json!({"summary": true}))["rendering"] == false
    });
    assert!(ended);
}
