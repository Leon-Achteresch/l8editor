use super::*;
use crate::tests::{plain_path, render_overwrite::link_dir};
use l8engine_project::Project;
use l8engine_project::render_queue::OutputFormat;

pub(super) fn setup() -> (Session, tempfile::TempDir, ItemId, ItemId) {
    let dir = tempfile::tempdir().unwrap();
    let mut s = Session::default();
    s.execute("comp.new", json!({"name":"Title","width":32,"height":32,"duration":1,"frameRate":3})).unwrap();
    let comp = s.state.active_comp.unwrap();
    let parent = s.execute("project.newFolder", json!({"name":"Package"})).unwrap()["item"].as_u64().unwrap();
    let folder = ItemId(s.execute("project.newFolder", json!({"name":"Deutsch","parent":parent})).unwrap()["item"].as_u64().unwrap());
    s.execute("project.move", json!({"item":comp.0,"folder":folder.0})).unwrap();
    s.execute("renderQueue.add", json!({"comp":comp.0,"output":dir.path().join("old/[compName].mp4"),"format":"h264"})).unwrap();
    (s, dir, comp, folder)
}
pub(super) fn read(s: &mut Session, dir: &Path) -> Result<Value> {
    let id = s.project.render_queue[0].id;
    s.execute(COMMAND, json!({"root":dir,"items":[id]}))
}

#[test]
fn nested_and_root_suggestions_leave_templates_state_history_and_disk_unchanged() {
    let (mut s, dir, comp, _) = setup();
    let project = s.project.to_json();
    let state = serde_json::to_value(&s.state).unwrap();
    let history = s.history.undo.len();
    let revision = s.revision;
    let result = read(&mut s, dir.path()).unwrap();
    let destination = plain_path(dir.path()).join("Package").join("Deutsch").join("Title.mp4");
    assert_eq!(result["root"], json!(plain_path(dir.path())));
    assert_eq!(result["items"][0]["relativeFolder"], "Package/Deutsch");
    assert_eq!(result["items"][0]["path"], json!(destination));
    assert_eq!(result["items"][0]["outputs"], json!([destination]));
    assert_eq!(s.project.to_json(), project);
    assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.revision, revision);
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    let roundtrip = Project::from_json(&project).unwrap();
    assert_eq!(roundtrip.to_json(), project);
    s.execute("project.move", json!({"item":comp.0,"folder":null})).unwrap();
    assert_eq!(read(&mut s, dir.path()).unwrap()["items"][0]["relativeFolder"], "");
}

#[test]
fn preview_does_not_intercept_undo_redo_and_recomputes_after_project_edits() {
    let (mut s, dir, _, folder) = setup();
    s.execute("project.rename", json!({"item":folder.0,"name":"English"})).unwrap();
    assert_eq!(read(&mut s, dir.path()).unwrap()["items"][0]["relativeFolder"], "Package/English");
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(read(&mut s, dir.path()).unwrap()["items"][0]["relativeFolder"], "Package/Deutsch");
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(read(&mut s, dir.path()).unwrap()["items"][0]["relativeFolder"], "Package/English");
    s.execute("file.newProject", json!({"force":true})).unwrap();
    assert!(s.execute(COMMAND, json!({"root":dir.path(),"items":[1]})).is_err());
}

#[test]
fn unsafe_folder_segments_are_rejected_without_sanitizing_or_creating_directories() {
    let (mut s, dir, _, folder) = setup();
    for name in [
        "",
        ".",
        "..",
        "../escape",
        "/absolute",
        "a/b",
        "a\\b",
        "C:drive",
        " bad",
        "bad.",
        "bad ",
        "CON.txt",
        "lpt9",
        "COM¹",
        "CON .txt",
        "nul.tar.gz",
        "conin$",
        "[compName]",
        "frames#",
        "a\n",
        "a*",
        "a?",
    ] {
        std::sync::Arc::make_mut(&mut s.project).item_mut(folder).unwrap().name = name.into();
        let before = s.project.to_json();
        assert!(read(&mut s, dir.path()).is_err(), "accepted {name:?}");
        assert_eq!(s.project.to_json(), before);
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }
    assert!(segment(&"a".repeat(256)).is_err());
    assert!(segment("Grüße – 日本語").is_ok());
}

#[test]
fn rejects_relative_traversal_missing_file_and_template_roots_and_bad_selections() {
    let (mut s, dir, _, _) = setup();
    for root in [
        "relative".into(),
        "".into(),
        dir.path().join("../other").to_string_lossy().into_owned(),
        dir.path().join(".").display().to_string(),
        dir.path().join("missing").display().to_string(),
    ] {
        assert!(read(&mut s, Path::new(&root)).is_err(), "accepted {root}");
    }
    let file = dir.path().join("file");
    std::fs::write(&file, b"preserve").unwrap();
    assert!(read(&mut s, &file).is_err());
    for items in [json!([]), json!([1, 1]), json!([999999]), json!(["1"]), json!([-1]), json!(null)] {
        assert!(s.execute(COMMAND, json!({"root":dir.path(),"items":items})).is_err());
    }
    assert_eq!(std::fs::read(file).unwrap(), b"preserve");
}

#[test]
fn malformed_parent_chains_are_rejected() {
    let (mut s, dir, comp, folder) = setup();
    std::sync::Arc::make_mut(&mut s.project).item_mut(folder).unwrap().parent = Some(folder);
    assert!(read(&mut s, dir.path()).is_err());
    std::sync::Arc::make_mut(&mut s.project).item_mut(folder).unwrap().parent = Some(ItemId(u64::MAX));
    assert!(read(&mut s, dir.path()).is_err());
    std::sync::Arc::make_mut(&mut s.project).item_mut(folder).unwrap().parent = Some(comp);
    assert!(read(&mut s, dir.path()).is_err());
}

#[test]
fn checks_collisions_with_unselected_items_and_additional_output_modules() {
    let (mut s, dir, comp, _) = setup();
    let destination = plain_path(dir.path()).join("Package/Deutsch/Title.mp4");
    let mut other = RenderQueueItem::new(800, comp);
    other.output.format = OutputFormat::H264;
    other.output.output = destination.display().to_string();
    std::sync::Arc::make_mut(&mut s.project).render_queue.push(other);
    assert!(read(&mut s, dir.path()).unwrap_err().to_string().contains("both write"));
    let mut extra = std::sync::Arc::make_mut(&mut s.project).render_queue.pop().unwrap().output;
    std::sync::Arc::make_mut(&mut s.project).render_queue[0].extra_outputs.push(extra.clone());
    assert!(read(&mut s, dir.path()).unwrap_err().to_string().contains("twice"));
    extra.output = dir.path().join("other.mp4").display().to_string();
    std::sync::Arc::make_mut(&mut s.project).render_queue[0].extra_outputs = vec![extra];
    let before = s.project.to_json();
    read(&mut s, dir.path()).unwrap();
    assert_eq!(s.project.to_json(), before);
}

#[test]
fn sequences_preserve_frame_pattern_and_use_renderer_frame_collisions() {
    let (mut s, dir, comp, _) = setup();
    let item = &mut std::sync::Arc::make_mut(&mut s.project).render_queue[0];
    item.output.format = OutputFormat::PngSequence;
    item.output.output = dir.path().join("old/[compName]_[####].png").display().to_string();
    let before = item.output.output.clone();
    let result = read(&mut s, dir.path()).unwrap();
    assert!(result["items"][0]["path"].as_str().unwrap().ends_with("Title_[####].png"));
    assert_eq!(s.project.render_queue[0].output.output, before);
    let mut other = RenderQueueItem::new(800, comp);
    other.output.format = OutputFormat::PngSequence;
    other.output.output = result["items"][0]["path"].as_str().unwrap().to_string();
    std::sync::Arc::make_mut(&mut s.project).render_queue.push(other);
    assert!(read(&mut s, dir.path()).is_err());
}

#[test]
fn rejects_unknown_filename_tokens_missing_comp_and_missing_version() {
    let (mut s, dir, comp, _) = setup();
    for name in ["[unknown].mp4", "[projectVersion].mp4", "bad:filename.mp4"] {
        std::sync::Arc::make_mut(&mut s.project).render_queue[0].output.output = name.into();
        assert!(read(&mut s, dir.path()).is_err());
    }
    std::sync::Arc::make_mut(&mut s.project).items.remove(&comp);
    assert!(read(&mut s, dir.path()).is_err());
}

#[test]
fn renderer_segments_and_bit_depth_names_are_reflected_and_protected_files_are_refused() {
    let (mut s, dir, _, _) = setup();
    let root = plain_path(dir.path());
    s.path = Some(root.join("Package/Deutsch/Title.mp4").display().to_string());
    assert!(read(&mut s, dir.path()).is_err());
    s.path = None;
    std::sync::Arc::make_mut(&mut s.project).render_queue[0].output.format = OutputFormat::PngSequence;
    std::sync::Arc::make_mut(&mut s.project).render_queue[0].output.output = "[compName]_[####].png".into();
    s.prefs.export.segment_sequences = true;
    s.prefs.export.segment_sequence_files = 1;
    s.prefs.export.append_bits_to_name = true;
    let result = read(&mut s, dir.path()).unwrap();
    let outputs = result["items"][0]["outputs"].as_array().unwrap();
    assert_eq!(outputs.len(), 3);
    assert!(outputs.iter().all(|path| path.as_str().unwrap().starts_with(root.join("Package").join("Deutsch").to_str().unwrap())));
    assert_ne!(outputs[0], result["items"][0]["path"]);
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
}

#[test]
fn equal_filenames_in_distinct_project_folders_are_allowed() {
    let (mut s, dir, _, _) = setup();
    s.execute("comp.new", json!({"name":"Other","width":32,"height":32,"duration":1})).unwrap();
    let comp = s.state.active_comp.unwrap();
    let folder = s.execute("project.newFolder", json!({"name":"Other folder"})).unwrap()["item"].as_u64().unwrap();
    s.execute("project.move", json!({"item":comp.0,"folder":folder})).unwrap();
    s.execute("renderQueue.add", json!({"comp":comp.0,"output":"Title.mp4","format":"h264"})).unwrap();
    let ids = s.project.render_queue.iter().map(|item| item.id).collect::<Vec<_>>();
    let result = s.execute(COMMAND, json!({"root":dir.path(),"items":ids})).unwrap();
    assert_eq!(result["items"].as_array().unwrap().len(), 2);
    assert_ne!(result["items"][0]["path"], result["items"][1]["path"]);
}

#[test]
fn excessive_segment_expansion_is_refused_before_materializing_outputs() {
    let (mut s, dir, _, _) = setup();
    s.prefs.export.segment_movies = true;
    s.execute("comp.settings", json!({"duration":1000})).unwrap();
    assert!(read(&mut s, dir.path()).unwrap_err().to_string().contains("Segmente"));
    s.prefs.export.segment_movies = false;
    s.prefs.export.segment_sequences = true;
    s.prefs.export.segment_sequence_files = 1;
    std::sync::Arc::make_mut(&mut s.project).render_queue[0].output.format = OutputFormat::PngSequence;
    assert!(read(&mut s, dir.path()).unwrap_err().to_string().contains("Segmente"));
}

#[test]
fn folders_that_differ_only_in_case_clash_where_the_system_ignores_case() {
    let (mut s, dir, _, folder) = setup();
    let parent = s.project.item(folder).unwrap().parent.unwrap();
    s.execute("comp.new", json!({"name":"Other","width":32,"height":32,"duration":1})).unwrap();
    let comp = s.state.active_comp.unwrap();
    let folder = s.execute("project.newFolder", json!({"name":"deutsch","parent":parent.0})).unwrap()["item"].as_u64().unwrap();
    s.execute("project.move", json!({"item":comp.0,"folder":folder})).unwrap();
    s.execute("renderQueue.add", json!({"comp":comp.0,"output":"Title.mp4","format":"h264"})).unwrap();
    let ids = s.project.render_queue.iter().map(|item| item.id).collect::<Vec<_>>();
    let result = s.execute(COMMAND, json!({"root":dir.path(),"items":ids}));
    assert_eq!(result.is_err(), cfg!(any(windows, target_os = "macos")), "{result:?}");
}

#[test]
fn rejects_symlinked_subfolders_but_resolves_explicit_root_alias() {
    let (mut s, dir, _, _) = setup();
    let outside = tempfile::tempdir().unwrap();
    link_dir(outside.path(), &dir.path().join("Package")).unwrap();
    assert!(read(&mut s, dir.path()).is_err());
    let _ = std::fs::remove_dir(dir.path().join("Package")).or_else(|_| std::fs::remove_file(dir.path().join("Package")));
    let alias = outside.path().join("explicit-root");
    link_dir(dir.path(), &alias).unwrap();
    let result = read(&mut s, &alias).unwrap();
    assert_eq!(result["root"], json!(plain_path(dir.path())));
}
