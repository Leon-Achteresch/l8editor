use super::tests::{read, setup};
use super::*;
use crate::{ExportJob, ExportResult, Exporter};
use l8engine_project::{
    Project,
    render_queue::{OutputFormat, RenderStatus},
};
use std::sync::Arc;

/// Same Job contract as host::FileExporter, with an optional filesystem change after session
/// preflight. Encoding/writes use the real export crate; no fake image writer is involved.
struct PngExporter {
    late: Option<&'static str>,
}
impl Exporter for PngExporter {
    fn formats(&self) -> Vec<OutputFormat> {
        vec![OutputFormat::PngSequence]
    }
    fn export(&self, job: &ExportJob, progress: &mut dyn FnMut(u64, u64) -> bool) -> std::result::Result<ExportResult, String> {
        if let Some(change) = self.late.filter(|change| *change != "cancel") {
            let path = Path::new(job.path);
            let parent = path.parent().unwrap();
            if change == "symlink" {
                std::fs::create_dir_all(parent.parent().unwrap()).unwrap();
                crate::tests::render_overwrite::link_dir(parent.parent().unwrap(), parent).unwrap();
            } else {
                std::fs::create_dir_all(parent).unwrap();
                std::fs::write(sequence_path(job.path, 0), b"late original").unwrap();
            }
        }
        let report = l8engine_export::export(
            &l8engine_export::Job {
                project: job.project,
                footage: job.footage,
                expr: job.expr,
                accel: job.accel,
                comp: job.item.comp,
                settings: &job.item.settings,
                output: &job.item.output,
                path: job.path,
                sink: None,
                nested_switches: job.nested_switches,
                options: l8engine_export::JobOptions {
                    log: job.item.log,
                    label: job.label.clone(),
                    storage: job.storage,
                    overflow: job.project.render_prefs.overflow_folders.clone(),
                    planned: job.planned,
                },
            },
            &mut |p| progress(p.done, p.total) && !(self.late == Some("cancel") && p.done > 0),
        )
        .map_err(|e| e.to_string())?;
        Ok(ExportResult {
            path: report.path,
            frames: report.frames,
            width: report.width,
            height: report.height,
            bytes: report.bytes,
            seconds: report.seconds,
            audio: report.audio,
            log: report.log,
            overflow: report.overflow,
            kept: report.kept.into_iter().collect(),
        })
    }
}
fn adopt(s: &mut Session, dir: &Path) -> Value {
    let preview = read(s, dir).unwrap();
    s.execute("renderQueue.applyProjectFolders", json!({"preview":preview,"freezeNames":true})).unwrap();
    preview
}
fn png(s: &mut Session) {
    let module = &mut Arc::make_mut(&mut s.project).render_queue[0].output;
    module.format = OutputFormat::PngSequence;
    module.output = "[compName]_[##].png".into();
    s.exporter = Some(Arc::new(PngExporter { late: None }));
}

#[test]
fn atomic_adoption_preserves_options_other_modules_templates_history_and_roundtrip() {
    let (mut s, dir, _, _) = setup();
    let mut other = s.project.render_queue[0].clone();
    other.id += 500;
    other.output.output = "other.mp4".into();
    let mut extra = other.output.clone();
    extra.output = "side.mp4".into();
    Arc::make_mut(&mut s.project).render_queue[0].extra_outputs.push(extra.clone());
    Arc::make_mut(&mut s.project).render_queue.push(other);
    let original = s.project.to_json();
    let history = s.history.undo.len();
    let ids = s.project.render_queue.iter().map(|item| item.id).collect::<Vec<_>>();
    let before = s.execute(COMMAND, json!({"items":ids,"root":dir.path()})).unwrap();
    assert!(s.execute("renderQueue.applyProjectFolders", json!({"preview":before})).is_err());
    assert_eq!(s.project.to_json(), original);
    s.execute("renderQueue.applyProjectFolders", json!({"preview":before,"freezeNames":true})).unwrap();
    assert_eq!(s.history.undo.len(), history + 1);
    let adopted = s.project.to_json();
    assert!(s.project.render_queue[0].output.destination_root.is_some());
    assert!(s.project.render_queue[1].output.destination_root.is_some());
    assert_eq!(s.project.render_queue[0].extra_outputs, vec![extra]);
    let mut templates = s.project.render_templates.clone();
    templates.save_output_module("No destination policy in presets", s.project.render_queue[0].output.clone());
    assert!(templates.output_module("No destination policy in presets").unwrap().destination_root.is_none());
    assert_eq!(Project::from_json(&adopted).unwrap().to_json(), adopted);
    s.execute("edit.undo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), original);
    s.execute("edit.redo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), adopted);
    assert!(s.execute("renderQueue.applyProjectFolders", json!({"preview":before,"freezeNames":true})).is_err());
    assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
}

#[test]
fn stale_project_prefs_selection_or_tampered_paths_never_partially_change_queue() {
    for change in ["edit", "prefs", "selection", "path", "project"] {
        let (mut s, dir, _, folder) = setup();
        let mut expected = read(&mut s, dir.path()).unwrap();
        match change {
            "edit" => {
                s.execute("project.rename", json!({"item":folder.0,"name":"Renamed"})).unwrap();
            }
            "prefs" => s.prefs_revision += 1,
            "selection" => expected["items"][0]["item"] = json!(99999),
            "path" => expected["items"][0]["path"] = json!(dir.path().join("../outside.mp4")),
            _ => {
                s.execute("file.newProject", json!({})).unwrap();
            }
        }
        let project = s.project.to_json();
        let history = s.history.undo.len();
        assert!(s.execute("renderQueue.applyProjectFolders", json!({"preview":expected,"freezeNames":true})).is_err(), "{change}");
        assert_eq!(s.project.to_json(), project);
        assert_eq!(s.history.undo.len(), history);
    }
}

#[test]
fn real_renderer_creates_pngs_under_adopted_folders_after_reload() {
    let (mut s, dir, _, _) = setup();
    png(&mut s);
    let preview = adopt(&mut s, dir.path());
    let saved = dir.path().join("Guarded.ecproj");
    s.execute("file.saveAs", json!({"path":saved})).unwrap();
    s.execute("file.newProject", json!({})).unwrap();
    s.execute("file.open", json!({"path":saved})).unwrap();
    assert!(s.project.render_queue[0].output.destination_root.is_some());
    s.execute("renderQueue.render", json!({"wait":true})).unwrap();
    assert_eq!(s.project.render_queue[0].status, RenderStatus::Done);
    let pattern = preview["items"][0]["path"].as_str().unwrap();
    for frame in 0..3 {
        let bytes = std::fs::read(sequence_path(pattern, frame)).unwrap();
        assert_eq!(&bytes[..8], b"\x89PNG\r\n\x1a\n");
        let image = image::load_from_memory(&bytes).unwrap();
        assert_eq!((image.width(), image.height()), (32, 32));
    }
    // Completed guarded outputs must not prevent adopting another job's new destination.
    let comp = s.project.render_queue[0].comp;
    s.execute("renderQueue.add", json!({"comp":comp.0,"output":"Other_[##].png","format":"png"})).unwrap();
    let next_id = s.project.render_queue.last().unwrap().id;
    let next = s.execute(COMMAND, json!({"root":dir.path(),"items":[next_id]})).unwrap();
    s.execute("renderQueue.applyProjectFolders", json!({"preview":next,"freezeNames":true})).unwrap();
    assert_eq!(s.project.render_queue[0].status, RenderStatus::Done);
}

#[test]
fn preexisting_outputs_or_late_write_failures_preserve_originals_and_report_failure() {
    for change in ["existing", "file-parent", "late-file", "symlink"] {
        let (mut s, dir, _, _) = setup();
        png(&mut s);
        let preview = adopt(&mut s, dir.path());
        let pattern = preview["items"][0]["path"].as_str().unwrap();
        let first = sequence_path(pattern, 0);
        if change == "existing" {
            let expected = read(&mut s, dir.path()).unwrap();
            std::fs::create_dir_all(Path::new(&first).parent().unwrap()).unwrap();
            std::fs::write(&first, b"original").unwrap();
            let before = s.project.to_json();
            assert!(s.execute("renderQueue.applyProjectFolders", json!({"preview":expected,"freezeNames":true})).is_err());
            assert_eq!(s.project.to_json(), before);
        } else if change == "file-parent" {
            std::fs::write(dir.path().join("Package"), b"blocked directory").unwrap();
        } else {
            s.exporter = Some(Arc::new(PngExporter { late: Some(if change == "symlink" { "symlink" } else { "file" }) }));
        }
        let _ = s.execute("renderQueue.render", json!({"wait":true}));
        assert!(matches!(s.project.render_queue[0].status, RenderStatus::Failed(_)), "{change}");
        if change == "existing" {
            assert_eq!(std::fs::read(&first).unwrap(), b"original");
        }
        if change == "late-file" {
            assert_eq!(std::fs::read(&first).unwrap(), b"late original");
        }
        if change == "file-parent" {
            assert_eq!(std::fs::read(dir.path().join("Package")).unwrap(), b"blocked directory");
        }
        if change == "symlink" {
            assert!(!dir.path().join("Package/Title_00.png").exists());
        }
    }
}

#[test]
fn guarded_cancellation_leaves_no_partial_files_behind() {
    let (mut s, dir, _, _) = setup();
    png(&mut s);
    let preview = adopt(&mut s, dir.path());
    s.exporter = Some(Arc::new(PngExporter { late: Some("cancel") }));
    let _ = s.execute("renderQueue.render", json!({"wait":true}));
    assert_eq!(s.project.render_queue[0].status, RenderStatus::UserStopped);
    let first = sequence_path(preview["items"][0]["path"].as_str().unwrap(), 0);
    let folder = Path::new(&first).parent().unwrap();
    assert_eq!(std::fs::read_dir(folder).unwrap().count(), 0);
    let staged = |entry: std::io::Result<std::fs::DirEntry>| entry.unwrap().file_name().to_string_lossy().starts_with(".l8engine-export-");
    assert!(!std::fs::read_dir(dir.path()).unwrap().any(staged));
}

#[cfg(windows)]
#[test]
fn a_network_share_and_a_prefixed_root_become_ordinary_paths_and_render() {
    let (mut s, dir, _, _) = setup();
    png(&mut s);
    let local = crate::tests::plain_path(dir.path());
    let text = local.to_str().unwrap();
    assert!(!text.starts_with('\\'), "{text}");
    assert_eq!(read(&mut s, &dir.path().canonicalize().unwrap()).unwrap()["root"], json!(local));
    let share = PathBuf::from(format!(r"\\localhost\{}$\{}", &text[..1], &text[3..]));
    if !share.is_dir() {
        eprintln!("skipping: the administrative share of this computer is not reachable");
        return;
    }
    let preview = adopt(&mut s, &share);
    assert_eq!(preview["root"].as_str().unwrap().to_lowercase(), share.to_str().unwrap().to_lowercase());
    s.execute("renderQueue.render", json!({"wait":true})).unwrap();
    assert_eq!(s.project.render_queue[0].status, RenderStatus::Done);
    assert!(local.join("Package").join("Deutsch").join("Title_00.png").is_file());
}
