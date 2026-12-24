use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

use l8engine_color::Label;
use l8engine_effects::Buf;
use l8engine_export::render_queue::*;
use l8engine_export::{ExportError, Job, JobOptions, Progress, Report, export};
use l8engine_project::{Comp, ItemId, ItemKind, LayerSource, Project, Solid, build};
use l8engine_render::{Accelerator, FxStep, Image, NoFootage, Renderer};
use l8engine_time::{FrameRate, Tick};

const OLD: &[u8] = b"the earlier video";
const FRAMES: i64 = 50;

struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Folder {
        let path = std::env::temp_dir().join(format!("l8-replacing-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&path);
        std::fs::create_dir_all(&path).unwrap();
        Folder(path)
    }

    fn text(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().into_owned()
    }

    fn write(&self, name: &str) {
        std::fs::write(self.0.join(name), OLD).unwrap();
    }

    fn read(&self, name: &str) -> Vec<u8> {
        std::fs::read(self.0.join(name)).unwrap()
    }

    fn names(&self) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(&self.0).unwrap().map(|entry| entry.unwrap().file_name().into_string().unwrap()).collect();
        names.sort();
        names
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn project() -> (Project, ItemId) {
    let mut p = Project::default();
    let mut comp = Comp::new(64, 48, FrameRate::new(25, 1), Tick::from_seconds_f64(2.0));
    let solid = p.add_item("Red", Label::Red, None, ItemKind::Solid(Solid { color: [1.0, 0.0, 0.0], width: 32, height: 24, pixel_aspect: 1.0 }));
    let layer = build::layer(&mut p, &comp, "Red", LayerSource::Solid { item: solid }, (32, 24), None);
    comp.layers.push(layer);
    let id = p.add_item("Comp", Label::Sandstone, None, ItemKind::Comp(comp.into()));
    (p, id)
}

fn run(format: OutputFormat, path: &str, progress: &mut dyn FnMut(&Progress) -> bool) -> l8engine_export::Result<Report> {
    run_with(format, path, &RenderSettings::default(), None, progress)
}

fn run_with(
    format: OutputFormat,
    path: &str,
    settings: &RenderSettings,
    accel: Option<&dyn Accelerator>,
    progress: &mut dyn FnMut(&Progress) -> bool,
) -> l8engine_export::Result<Report> {
    run_module(&OutputModule::for_format(format), path, settings, (accel, &[]), progress)
}

fn run_module(
    output: &OutputModule,
    path: &str,
    settings: &RenderSettings,
    (accel, planned): (Option<&dyn Accelerator>, &[String]),
    progress: &mut dyn FnMut(&Progress) -> bool,
) -> l8engine_export::Result<Report> {
    let (project, comp) = project();
    let job = Job {
        project: &project,
        footage: &NoFootage,
        expr: None,
        accel,
        comp,
        settings,
        output,
        path,
        sink: None,
        options: JobOptions { planned, ..Default::default() },
        nested_switches: true,
    };
    export(&job, progress)
}

fn output(format: OutputFormat) -> (String, Vec<String>) {
    let extension = format.extension();
    if format.is_sequence() {
        let pattern = format!("clip_[#####].{extension}");
        let files = (0..FRAMES).map(|frame| sequence_path(&pattern, frame)).collect();
        (pattern, files)
    } else {
        let name = format!("clip.{extension}");
        (name.clone(), vec![name])
    }
}

#[test]
fn every_format_leaves_the_earlier_files_alone_until_the_new_ones_are_complete() {
    for format in OutputFormat::ALL {
        let folder = Folder::new(&format!("complete-{format:?}"));
        let (name, files) = output(format);
        files.iter().for_each(|file| folder.write(file));
        let mut checked = 0;
        let report = run(format, &folder.text(&name), &mut |_| {
            files.iter().for_each(|file| assert_eq!(folder.read(file), OLD, "{format:?} {file}"));
            checked += 1;
            true
        })
        .unwrap();
        assert!(checked > 0, "{format:?}");
        assert_eq!(folder.names(), files, "{format:?}");
        files.iter().for_each(|file| assert_ne!(folder.read(file), OLD, "{format:?} {file}"));
        assert_eq!(Path::new(&report.path), folder.0.join(&files[0]), "{format:?}");
    }
}

#[test]
fn stopping_an_export_keeps_the_earlier_files_and_leaves_nothing_behind() {
    for format in OutputFormat::ALL {
        for stop_at_the_end in [false, true] {
            let folder = Folder::new(&format!("stop-{format:?}-{stop_at_the_end}"));
            let (name, files) = output(format);
            files.iter().for_each(|file| folder.write(file));
            let result = run(format, &folder.text(&name), &mut |progress| if stop_at_the_end { progress.done < progress.total } else { progress.done == 0 });
            assert!(matches!(result, Err(ExportError::Cancelled)), "{format:?} {result:?}");
            assert_eq!(folder.names(), files, "{format:?}");
            files.iter().for_each(|file| assert_eq!(folder.read(file), OLD, "{format:?} {file}"));
        }
    }
}

#[test]
fn a_failure_in_the_middle_keeps_the_earlier_frames() {
    let folder = Folder::new("failure");
    let (name, files) = output(OutputFormat::PngSequence);
    let blocked = &files[30];
    files.iter().filter(|file| *file != blocked).for_each(|file| folder.write(file));
    std::fs::create_dir(folder.0.join(blocked)).unwrap();
    assert!(matches!(run(OutputFormat::PngSequence, &folder.text(&name), &mut |_| true), Err(ExportError::Io(_))));
    files.iter().filter(|file| *file != blocked).for_each(|file| assert_eq!(folder.read(file), OLD, "{file}"));
    assert_eq!(folder.names().len(), files.len() + 1, "the frames and the log of the failure: {:?}", folder.names());
}

struct Crashing(AtomicUsize);

impl Accelerator for Crashing {
    fn name(&self) -> String {
        "crashing".into()
    }
    fn comp_frame(&self, _: &Renderer, _: ItemId, _: Tick) -> Option<Image> {
        assert!(self.0.fetch_add(1, Ordering::SeqCst) < 40, "the device is gone");
        Some(Image::filled(64, 48, [0.0, 1.0, 0.0, 1.0]))
    }
    fn supports_effect(&self, _: &str) -> bool {
        false
    }
    fn effects(&self, _: &[FxStep], _: &Buf, _: Option<f32>) -> Option<Buf> {
        None
    }
}

#[test]
fn a_crash_in_the_middle_keeps_the_earlier_file_and_leaves_nothing_behind() {
    for format in [OutputFormat::H264, OutputFormat::Gif, OutputFormat::PngSequence] {
        let folder = Folder::new(&format!("crash-{format:?}"));
        let (name, files) = output(format);
        files.iter().for_each(|file| folder.write(file));
        let gpu = Crashing(AtomicUsize::new(0));
        let path = folder.text(&name);
        let crashed = catch_unwind(AssertUnwindSafe(|| run_with(format, &path, &RenderSettings::default(), Some(&gpu), &mut |_| true)));
        assert!(crashed.is_err(), "{format:?}");
        assert_eq!(folder.names(), files, "{format:?}");
        files.iter().for_each(|file| assert_eq!(folder.read(file), OLD, "{format:?} {file}"));
    }
}

#[test]
fn the_next_export_clears_what_a_killed_one_left_but_not_what_a_running_one_uses() {
    let folder = Folder::new("killed");
    for name in [".l8engine-export-1a2b", ".l8engine-export-3c4d", ".l8engine-export-", ".l8engine-export-notes", "l8engine-export-1a2b"] {
        std::fs::create_dir(folder.0.join(name)).unwrap();
        folder.write(&format!("{name}/lock"));
        folder.write(&format!("{name}/1"));
    }
    let running = std::fs::OpenOptions::new().write(true).open(folder.0.join(".l8engine-export-3c4d/lock")).unwrap();
    running.lock().unwrap();
    run(OutputFormat::Gif, &folder.text("clip.gif"), &mut |_| true).unwrap();
    assert_eq!(folder.names(), [".l8engine-export-", ".l8engine-export-3c4d", ".l8engine-export-notes", "clip.gif", "l8engine-export-1a2b"]);
    assert_eq!(folder.read(".l8engine-export-3c4d/1"), OLD);
    drop(running);
    run(OutputFormat::Gif, &folder.text("clip.gif"), &mut |_| true).unwrap();
    assert_eq!(folder.names(), [".l8engine-export-", ".l8engine-export-notes", "clip.gif", "l8engine-export-1a2b"]);
}

#[test]
fn exports_running_at_once_in_one_folder_do_not_disturb_each_other() {
    let folder = Folder::new("at-once");
    std::thread::scope(|scope| {
        for number in 0..8 {
            let path = folder.text(&format!("clip{number}.gif"));
            scope.spawn(move || run(OutputFormat::Gif, &path, &mut |_| true).unwrap());
        }
    });
    assert_eq!(folder.names(), (0..8).map(|number| format!("clip{number}.gif")).collect::<Vec<_>>());
}

#[test]
fn a_write_protected_file_is_refused_before_anything_is_rendered() {
    let folder = Folder::new("protected");
    folder.write("clip.gif");
    let path = folder.0.join("clip.gif");
    let mut permissions = std::fs::metadata(&path).unwrap().permissions();
    permissions.set_readonly(true);
    std::fs::set_permissions(&path, permissions.clone()).unwrap();
    if std::fs::OpenOptions::new().write(true).open(&path).is_ok() {
        return;
    }
    let mut rendered = 0;
    let result = run(OutputFormat::Gif, &folder.text("clip.gif"), &mut |progress| {
        rendered = progress.done;
        true
    });
    assert!(matches!(result, Err(ExportError::Io(_))), "{result:?}");
    assert_eq!((rendered, folder.read("clip.gif")), (0, OLD.to_vec()));
    #[expect(clippy::permissions_set_readonly_false, reason = "the test's own file")]
    permissions.set_readonly(false);
    std::fs::set_permissions(&path, permissions).unwrap();
}

fn written_during(folder: &Folder, names: &[&str]) -> impl FnMut(&Progress) -> bool {
    let files: Vec<PathBuf> = names.iter().map(|name| folder.0.join(name)).collect();
    move |progress| {
        if progress.done > 0 {
            files.iter().filter(|file| !file.exists()).for_each(|file| std::fs::write(file, OLD).unwrap());
        }
        true
    }
}

#[test]
fn a_file_that_appears_while_the_export_runs_is_not_replaced() {
    let folder = Folder::new("appears");
    let planned = [folder.text("clip.gif"), folder.text("CLIP_1.gif"), folder.text("clip_2.gif")];
    let gif = OutputModule::for_format(OutputFormat::Gif);
    let report = run_module(&gif, &planned[0], &RenderSettings::default(), (None, &planned), &mut written_during(&folder, &["clip.gif"])).unwrap();
    assert_eq!(folder.read("clip.gif"), OLD);
    assert_eq!(report.kept, Some(KeptOutput { wanted: folder.text("clip.gif"), path: folder.text("clip_3.gif") }));
    assert_eq!((report.path, folder.names()), (folder.text("clip_3.gif"), vec!["clip.gif".into(), "clip_3.gif".into()]), "planned names stay free");
}

#[test]
fn a_whole_sequence_moves_to_a_free_name_starting_with_its_first_frame() {
    let folder = Folder::new("sequence-appears");
    let settings =
        RenderSettings { time_span: TimeSpan::Custom { start: Tick::from_seconds_f64(0.32), end: Tick::from_seconds_f64(0.8) }, ..Default::default() };
    let path = folder.text("clip_#.png");
    let report = run_with(OutputFormat::PngSequence, &path, &settings, None, &mut written_during(&folder, &["clip_11.png"])).unwrap();
    assert_eq!(folder.read("clip_11.png"), OLD);
    assert_eq!(folder.names().len(), 13, "{:?}", folder.names());
    assert!((8..20).all(|frame| folder.0.join(format!("clip_1_{frame}.png")).is_file()));
    assert_eq!(report.kept, Some(KeptOutput { wanted: folder.text("clip_8.png"), path: folder.text("clip_1_8.png") }));
    assert_eq!(report.path, folder.text("clip_1_8.png"));
}

#[test]
fn a_project_folder_keeps_a_file_that_appears_while_the_export_runs() {
    let folder = Folder::new("guarded-appears");
    let root = folder.0.canonicalize().unwrap().to_str().unwrap().trim_start_matches(r"\\?\").to_string();
    let output = OutputModule { destination_root: Some(root.clone()), ..OutputModule::for_format(OutputFormat::Gif) };
    let path = |name: &str| Path::new(&root).join("titles").join(name).to_string_lossy().into_owned();
    let mut appears = written_during(&folder, &["titles/clip.gif"]);
    let report = run_module(&output, &path("clip.gif"), &RenderSettings::default(), (None, &[]), &mut appears).unwrap();
    assert_eq!(folder.read("titles/clip.gif"), OLD);
    assert!(folder.read("titles/clip_1.gif").starts_with(b"GIF89a"));
    assert_eq!((report.path, folder.names()), (path("clip_1.gif"), vec!["titles".to_string()]));
}

#[test]
fn a_name_that_cannot_exist_is_refused_before_anything_is_rendered() {
    let folder = Folder::new("names");
    let long = format!("{}.gif", "n".repeat(300));
    let names = if cfg!(windows) { vec![long.as_str(), "clip:1.gif", "clip?.gif"] } else { vec![long.as_str()] };
    for name in names {
        let mut rendered = 0;
        let result = run(OutputFormat::Gif, &folder.text(name), &mut |progress| {
            rendered = progress.done;
            true
        });
        assert!(matches!(result, Err(ExportError::Io(_))), "{name} {result:?}");
        assert_eq!(rendered, 0, "{name}");
    }
    assert!(folder.names().iter().all(|name| name.ends_with("_RenderLog.txt")), "{:?}", folder.names());
}

#[test]
fn an_export_can_still_be_stopped_while_the_finished_files_are_saved() {
    let folder = Folder::new("late-stop");
    let (name, files) = output(OutputFormat::PngSequence);
    files.iter().for_each(|file| folder.write(file));
    let mut complete = 0;
    let result = run(OutputFormat::PngSequence, &folder.text(&name), &mut |progress| {
        complete += usize::from(progress.done == progress.total);
        complete < 2
    });
    assert!(matches!(result, Err(ExportError::Cancelled)), "{result:?}");
    files.iter().for_each(|file| assert_eq!(folder.read(file), OLD, "{file}"));
    assert_eq!(folder.names(), files);
}

const OTHER_APP: &str = "L8_REPLACING_OUTPUTS_FOLDER";

#[test]
#[ignore = "run by exports_of_several_apps_share_a_folder"]
fn another_app_exports_into_the_folder() {
    let Some(folder) = std::env::var_os(OTHER_APP) else { return };
    let path = Path::new(&folder).join(format!("clip{}.gif", std::process::id()));
    for _ in 0..12 {
        run(OutputFormat::Gif, path.to_str().unwrap(), &mut |_| true).unwrap();
    }
}

#[test]
fn exports_of_several_apps_share_a_folder() {
    let folder = Folder::new("several-apps");
    let name = "replacing_outputs::another_app_exports_into_the_folder";
    let app = || std::process::Command::new(std::env::current_exe().unwrap()).args([name, "--exact", "--ignored"]).env(OTHER_APP, &folder.0).output().unwrap();
    std::thread::scope(|scope| {
        for running in (0..4).map(|_| scope.spawn(app)).collect::<Vec<_>>() {
            let output = running.join().unwrap();
            assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stdout));
        }
    });
    assert_eq!(folder.names().len(), 4, "{:?}", folder.names());
    assert!(folder.names().iter().all(|name| folder.read(name).starts_with(b"GIF89a")));
}

#[test]
fn frames_that_never_replace_anything_appear_as_soon_as_they_are_finished() {
    let folder = Folder::new("resume");
    let (name, files) = output(OutputFormat::PngSequence);
    folder.write(&files[0]);
    let settings = RenderSettings { skip_existing: true, ..Default::default() };
    run_with(OutputFormat::PngSequence, &folder.text(&name), &settings, None, &mut |progress| {
        assert!((0..progress.done as usize).all(|frame| folder.0.join(&files[frame]).is_file()));
        true
    })
    .unwrap();
    assert_eq!(folder.read(&files[0]), OLD);
    assert_eq!(folder.names(), files);
}

#[test]
fn a_frame_number_in_the_folder_name_is_staged_beside_those_folders() {
    let folder = Folder::new("numbered-folders");
    let path = folder.text("shot_##/frame.png");
    run(OutputFormat::PngSequence, &path, &mut |_| true).unwrap();
    assert_eq!(folder.names(), (0..FRAMES).map(|frame| format!("shot_{frame:02}")).collect::<Vec<_>>());
    assert!((0..FRAMES).all(|frame| folder.0.join(format!("shot_{frame:02}/frame.png")).is_file()));
}

#[cfg(unix)]
#[test]
fn a_link_stays_a_link_to_the_replaced_file() {
    let folder = Folder::new("link");
    std::fs::create_dir(folder.0.join("elsewhere")).unwrap();
    folder.write("elsewhere/real.gif");
    std::os::unix::fs::symlink(folder.0.join("elsewhere/real.gif"), folder.0.join("clip.gif")).unwrap();
    run(OutputFormat::Gif, &folder.text("clip.gif"), &mut |_| true).unwrap();
    assert!(std::fs::symlink_metadata(folder.0.join("clip.gif")).unwrap().is_symlink());
    assert!(folder.read("elsewhere/real.gif").starts_with(b"GIF89a"));
    assert_eq!(std::fs::read_dir(folder.0.join("elsewhere")).unwrap().count(), 1);
}

#[cfg(windows)]
#[test]
fn a_file_open_in_another_program_stays_and_the_new_one_gets_a_free_name() {
    use std::os::windows::fs::OpenOptionsExt;
    const SHARE_READ: u32 = 1;
    for format in [OutputFormat::H264, OutputFormat::Gif, OutputFormat::PngSequence] {
        let folder = Folder::new(&format!("open-{format:?}"));
        let (name, files) = output(format);
        files.iter().for_each(|file| folder.write(file));
        let taken = if format.is_sequence() { "clip_1_00007.png".to_string() } else { files[0].replace("clip", "clip_1") };
        folder.write(&taken);
        let player = std::fs::OpenOptions::new().read(true).share_mode(SHARE_READ).open(folder.0.join(files.last().unwrap())).unwrap();
        let report = run(format, &folder.text(&name), &mut |_| true).unwrap();
        files.iter().chain([&taken]).for_each(|file| assert_eq!(folder.read(file), OLD, "{format:?} {file}"));
        let beside: Vec<String> = files.iter().map(|file| file.replace("clip", "clip_2")).collect();
        beside.iter().for_each(|file| assert_ne!(folder.read(file), OLD, "{format:?} {file}"));
        assert_eq!(folder.names().len(), files.len() * 2 + 1);
        assert_eq!(Path::new(&report.path), folder.0.join(&beside[0]));
        assert_eq!(report.kept, Some(KeptOutput { wanted: folder.text(&files[0]), path: folder.text(&beside[0]) }));
        drop(player);
        let report = run(format, &folder.text(&name), &mut |_| true).unwrap();
        assert_eq!(report.kept, None);
        files.iter().for_each(|file| assert_ne!(folder.read(file), OLD, "{format:?} {file}"));
    }
}
