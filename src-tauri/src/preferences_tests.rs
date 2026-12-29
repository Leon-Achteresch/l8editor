use super::*;
use crate::l8engine::Engine;
use std::sync::mpsc;

struct Home {
    folder: tempfile::TempDir,
}

impl Home {
    fn new() -> Self {
        let home = Home { folder: tempfile::tempdir().unwrap() };
        home.write_settings(json!({}));
        home
    }

    fn path(&self, name: &str) -> PathBuf {
        self.folder.path().join(name)
    }

    fn write_settings(&self, extra: Value) {
        let mut settings = json!({"version": 4, "disk": {
            "diskCacheFolder": self.path("cache"),
            "mediaCacheFolder": self.path("cache/media"),
            "conformedMediaFolder": self.path("cache/audio"),
        }});
        for (key, value) in extra.as_object().unwrap() {
            settings[key] = value.clone();
        }
        std::fs::create_dir_all(self.path("config")).unwrap();
        std::fs::write(self.path("config/prefs.json"), settings.to_string()).unwrap();
    }

    fn start(&self) -> Engine {
        Engine::start_in(self.path("config"), |_| {}).unwrap()
    }
}

fn call(engine: &Engine, command: &str, params: Value) -> Value {
    engine.call(command.into(), params).unwrap()
}

#[test]
fn a_project_the_app_crashed_with_is_named_until_it_was_closed_well() {
    let home = Home::new();
    let project = json!(home.path("Film.ecproj"));
    let reported = |engine: &Engine| call(engine, "l8.startReport", json!({}))["crashed"].clone();
    let engine = home.start();
    call(&engine, "prefs.set", json!({"key": "startup.offerCrashRecovery", "value": false}));
    call(&engine, "file.saveAs", json!({"path": project}));
    crash(engine);
    for _ in 0..2 {
        let next = home.start();
        assert_eq!(reported(&next), project);
        next.shut_down();
    }
    let next = home.start();
    call(&next, "file.open", json!({"path": project}));
    next.shut_down();
    assert_eq!(reported(&home.start()), Value::Null);
}

#[test]
fn an_update_that_ends_the_app_is_no_crash_and_a_failed_one_changes_nothing() {
    for (ended, crashed) in [(json!([true]), false), (json!([true, false]), true)] {
        let home = Home::new();
        let project = json!(home.path("Film.ecproj"));
        let engine = home.start();
        call(&engine, "file.saveAs", json!({"path": project}));
        for step in ended.as_array().unwrap() {
            call(&engine, "l8.endSession", json!({"ended": step}));
        }
        crash(engine);
        assert_eq!(call(&home.start(), "l8.startReport", json!({}))["crashed"], if crashed { project } else { Value::Null });
    }
}

#[test]
fn a_project_the_app_crashed_with_while_opening_it_is_named() {
    let home = Home::new();
    let broken = home.path("Kaputt.ecproj");
    std::fs::write(&broken, "{").unwrap();
    let engine = home.start();
    assert!(engine.call("file.open".into(), json!({"path": broken})).is_err());
    crash(engine);
    let next = home.start();
    assert_eq!(call(&next, "l8.startReport", json!({}))["crashed"], Value::Null, "the project was refused, not left open");
    next.shut_down();
    std::fs::write(home.path("config/session.lock"), "{}").unwrap();
    std::fs::write(home.path("config/opening-project"), broken.to_str().unwrap()).unwrap();
    assert_eq!(call(&home.start(), "l8.startReport", json!({}))["crashed"], json!(broken));
}

fn crash(engine: Engine) {
    call(&engine, "project.summary", json!({}));
    drop(engine);
}

#[test]
fn settings_and_shortcuts_survive_a_restart() {
    let home = Home::new();
    let engine = home.start();
    assert_eq!(call(&engine, "prefs.set", json!({"key": "general.undoLevels", "value": 5000}))["general.undoLevels"], json!(99));
    call(&engine, "shortcuts.set", json!({"command": "editor.cutTool", "keys": "Shift+C"}));
    engine.shut_down();
    let again = home.start();
    assert_eq!(call(&again, "prefs.get", json!({"key": "general.undoLevels"})), json!(99));
    let tool = call(&again, "shortcuts.list", json!({"query": "editor.cutTool"}));
    assert_eq!(tool["commands"][0]["keys"], json!(["Shift+C"]));
    assert_eq!(call(&again, "l8.startReport", json!({})), json!({"damaged": false, "recovery": null, "crashed": null}));
}

#[test]
fn damaged_settings_are_kept_aside_and_reported_once() {
    for content in ["{\"general\":{\"undoLe", "", "[]", "{\"active\":\"Mine\",\"presets\":{}}", "\u{0}\u{0}\u{0}"] {
        let home = Home::new();
        std::fs::write(home.path("config/shortcuts.json"), content).unwrap();
        let engine = home.start();
        assert_eq!(call(&engine, "l8.startReport", json!({}))["damaged"], json!(true), "{content:?}");
        assert_eq!(call(&engine, "l8.startReport", json!({"done": true}))["damaged"], json!(false));
        assert_eq!(std::fs::read_to_string(home.path("config/shortcuts.damaged")).unwrap(), content);
        assert!(call(&engine, "shortcuts.list", json!({"assigned": true}))["count"].as_u64().unwrap() > 20);
    }
}

#[test]
fn every_damaged_file_is_kept_aside_and_intact_ones_stay() {
    let home = Home::new();
    let config = home.path("config");
    assert!(!set_damaged_files_aside(&config));
    assert!(home.path("config/prefs.json").is_file());
    for name in [PREFS_FILE, SHORTCUTS_FILE] {
        std::fs::write(config.join(name), "{").unwrap();
    }
    assert!(set_damaged_files_aside(&config));
    for name in ["prefs", "shortcuts"] {
        assert_eq!(std::fs::read_to_string(home.path(&format!("config/{name}.damaged"))).unwrap(), "{");
        assert!(!home.path(&format!("config/{name}.json")).exists());
    }
    assert!(!set_damaged_files_aside(&config));
}

#[test]
fn values_outside_the_limits_and_unknown_keys_do_not_lose_the_rest() {
    let home = Home::new();
    home.write_settings(json!({"general": {"undoLevels": "viele"}, "autoSave": {"intervalMinutes": 100_000, "maxVersions": 0}, "futureKey": {"a": 1}}));
    let engine = home.start();
    let prefs = call(&engine, "prefs.get", json!({}));
    assert_eq!(prefs["general"]["undoLevels"], json!(32));
    assert_eq!((&prefs["autoSave"]["intervalMinutes"], &prefs["autoSave"]["maxVersions"]), (&json!(240), &json!(1)));
    assert_eq!(prefs["futureKey"], json!({"a": 1}));
}

#[test]
fn a_crash_offers_the_backup_until_it_is_answered_but_a_clean_exit_does_not() {
    let home = Home::new();
    let engine = home.start();
    call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Gerettet"}));
    call(&engine, "file.autoSave", json!({}));
    call(&engine, "l8.backups", json!({}));
    engine.with(|backend| backend.session().unwrap().autosave_wait().unwrap()).unwrap().recv().unwrap();
    crash(engine);

    let unanswered = home.start();
    let first = call(&unanswered, "l8.startReport", json!({}))["recovery"].clone();
    unanswered.shut_down();
    drop(unanswered);
    let next = home.start();
    let offer = call(&next, "l8.startReport", json!({}))["recovery"].clone();
    assert_eq!(offer, first, "closing the app does not answer the offer");
    assert_eq!(offer["project"], Value::Null);
    call(&next, "file.open", json!({"path": offer["path"]}));
    call(&next, "l8.adoptBackup", json!({"path": offer["path"], "project": null}));
    let summary = call(&next, "project.summary", json!({}));
    assert_eq!((&summary["path"], &summary["dirty"]), (&Value::Null, &json!(true)));
    assert_eq!(call(&next, "prefs.get", json!({"key": "recentProjects"})), json!([]));
    assert_eq!(call(&next, "l8.startReport", json!({"done": true}))["recovery"], Value::Null);
    next.discard_changes().unwrap();
    next.shut_down();

    assert_eq!(call(&home.start(), "l8.startReport", json!({}))["recovery"], Value::Null);
}

struct Unsaved {
    home: Home,
    engine: Engine,
    project: PathBuf,
    saved: Vec<u8>,
}

fn unsaved_changes() -> Unsaved {
    let home = Home::new();
    let project = home.path("Film.ecproj");
    let engine = home.start();
    call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Gespeichert"}));
    call(&engine, "file.saveAs", json!({"path": project}));
    let saved = std::fs::read(&project).unwrap();
    std::thread::sleep(Duration::from_millis(20));
    call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Ungespeichert"}));
    Unsaved { home, engine, project, saved }
}

fn back_up(engine: &Engine) {
    call(engine, "file.autoSave", json!({}));
    engine.with(|backend| backend.session().unwrap().autosave_wait().unwrap()).unwrap().recv().unwrap();
}

fn backups(home: &Home) -> usize {
    std::fs::read_dir(home.path(autosave::AUTOSAVE_FOLDER)).map_or(0, |entries| entries.count())
}

#[test]
fn a_shutdown_with_unsaved_changes_backs_them_up_and_offers_the_backup() {
    for backed_up_before in [false, true] {
        let Unsaved { home, engine, project, saved } = unsaved_changes();
        if backed_up_before {
            back_up(&engine);
            call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Zuletzt"}));
        }
        engine.shut_down();
        drop(engine);
        assert_eq!(std::fs::read(&project).unwrap(), saved, "the saved project stays as it was");
        assert_eq!(backups(&home), 1 + usize::from(backed_up_before), "an earlier backup is kept");
        let report = call(&home.start(), "l8.startReport", json!({}));
        assert_eq!((&report["crashed"], &report["recovery"]["project"]), (&json!(project), &json!(project)));
        let backup = std::fs::read_to_string(report["recovery"]["path"].as_str().unwrap()).unwrap();
        assert!(backup.contains(if backed_up_before { "Zuletzt" } else { "Ungespeichert" }));
    }
}

struct FullDisk(Arc<dyn ConfigStore>);

impl FileOps for FullDisk {
    fn list(&self, dir: &Path) -> Vec<(String, SystemTime)> {
        self.0.files().list(dir)
    }
    fn write(&self, _: &Path, _: &[u8]) -> IoResult<()> {
        Err(Error::from(std::io::ErrorKind::StorageFull))
    }
    fn remove(&self, path: &Path) -> IoResult<()> {
        self.0.files().remove(path)
    }
    fn is_file(&self, path: &Path) -> bool {
        self.0.files().is_file(path)
    }
}

impl ConfigStore for FullDisk {
    fn read(&self, name: &str) -> Option<String> {
        self.0.read(name)
    }
    fn write(&self, name: &str, data: &str) -> IoResult<()> {
        self.0.write(name, data)
    }
    fn remove(&self, name: &str) -> IoResult<()> {
        self.0.remove(name)
    }
    fn dir(&self) -> Option<PathBuf> {
        self.0.dir()
    }
    fn files(&self) -> &dyn FileOps {
        self
    }
}

fn fill_disk(engine: &Engine) {
    let fill = |backend: &mut Backend| {
        let session = backend.session().unwrap();
        session.config = session.config.take().map(|config| Arc::new(FullDisk(config)) as Arc<dyn ConfigStore>);
    };
    engine.with(fill).unwrap().recv().unwrap();
}

#[test]
fn a_failed_backup_offers_nothing_the_user_discarded_but_an_earlier_one_of_the_same_work() {
    for (titled, backed_up_before) in [(false, false), (false, true), (true, false), (true, true)] {
        let home = Home::new();
        let project = json!({"path": home.path("Film.ecproj")});
        let add = |engine: &Engine, name: &str| call(engine, "comp.new", json!({"width": 64, "height": 36, "name": name}));
        let engine = home.start();
        add(&engine, "Grund");
        if titled {
            call(&engine, "file.saveAs", project.clone());
            std::thread::sleep(Duration::from_millis(20));
        }
        add(&engine, "Verworfen");
        back_up(&engine);
        engine.discard_changes().unwrap();
        engine.shut_down();
        let engine = home.start();
        if titled {
            call(&engine, "file.open", project);
        }
        add(&engine, "Neue Arbeit");
        if backed_up_before {
            std::thread::sleep(Duration::from_millis(20));
            back_up(&engine);
            add(&engine, "Zuletzt");
        }
        fill_disk(&engine);
        engine.shut_down();
        let offer = call(&home.start(), "l8.startReport", json!({}))["recovery"]["path"].clone();
        let text = offer.as_str().map(|path| std::fs::read_to_string(path).unwrap());
        assert_eq!(text.is_some_and(|text| text.contains("Neue Arbeit") && !text.contains("Verworfen")), backed_up_before);
        assert_eq!(offer.is_string(), backed_up_before, "titled {titled}");
    }
}

#[test]
fn a_shutdown_writes_no_second_backup_of_the_same_changes() {
    let Unsaved { home, engine, .. } = unsaved_changes();
    back_up(&engine);
    engine.shut_down();
    drop(engine);
    assert_eq!(backups(&home), 1);
    assert!(call(&home.start(), "l8.startReport", json!({}))["recovery"]["path"].is_string());
}

#[test]
fn changes_that_were_discarded_or_saved_are_not_offered() {
    for discarded in [false, true] {
        let Unsaved { home, engine, .. } = unsaved_changes();
        back_up(&engine);
        if discarded {
            engine.discard_changes().unwrap();
        } else {
            call(&engine, "file.save", json!({}));
        }
        engine.shut_down();
        drop(engine);
        assert_eq!(backups(&home), 1);
        assert_eq!(call(&home.start(), "l8.startReport", json!({})), json!({"damaged": false, "recovery": null, "crashed": null}));
    }
}

#[test]
fn an_older_backup_never_takes_the_place_of_a_newer_project_file() {
    let Unsaved { home, engine, .. } = unsaved_changes();
    let project = home.path("Film.ecproj");
    back_up(&engine);
    let backup = call(&engine, "l8.backups", json!({}))["items"][0]["path"].clone();
    let adopt = || {
        call(&engine, "file.open", json!({"path": backup}));
        call(&engine, "l8.adoptBackup", json!({"path": backup, "project": project}))
    };
    assert_eq!(adopt()["projectNewer"], json!(false));
    assert_eq!(call(&engine, "project.summary", json!({}))["path"], json!(project));
    std::thread::sleep(Duration::from_millis(20));
    call(&engine, "file.save", json!({}));
    let newer = std::fs::read(&project).unwrap();
    assert_eq!(adopt()["projectNewer"], json!(true));
    let summary = call(&engine, "project.summary", json!({}));
    assert_eq!((&summary["path"], &summary["dirty"]), (&Value::Null, &json!(true)));
    assert!(engine.call("file.save".into(), json!({})).is_err(), "saving asks for a place");
    assert_eq!(std::fs::read(&project).unwrap(), newer);
}

#[test]
fn a_new_project_leaves_the_newest_backup_of_an_older_one_alone() {
    let Unsaved { home, engine, .. } = unsaved_changes();
    back_up(&engine);
    for name in ["Erstes", "Zweites"] {
        call(&engine, "file.newProject", json!({}));
        call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": name}));
        back_up(&engine);
        std::thread::sleep(Duration::from_millis(20));
    }
    call(&engine, "file.open", json!({"path": home.path("Film.ecproj")}));
    call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Film"}));
    back_up(&engine);
    call(&engine, "file.newProject", json!({}));
    call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Drittes"}));
    engine.shut_down();
    let folder = home.path("config").join(autosave::AUTOSAVE_FOLDER);
    let texts: Vec<String> = std::fs::read_dir(folder).unwrap().map(|entry| std::fs::read_to_string(entry.unwrap().path()).unwrap()).collect();
    for name in ["Erstes", "Zweites", "Drittes"] {
        assert!(texts.iter().any(|text| text.contains(name)), "{name}");
    }
}

#[test]
fn a_shutdown_backs_up_an_untitled_project_but_neither_writes_nor_offers_any_when_backups_are_turned_off() {
    for enabled in [true, false] {
        let home = Home::new();
        let engine = home.start();
        call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Älter"}));
        back_up(&engine);
        engine.discard_changes().unwrap();
        engine.shut_down();
        drop(engine);
        home.write_settings(json!({"autoSave": {"enabled": enabled}}));
        let engine = home.start();
        call(&engine, "comp.new", json!({"width": 64, "height": 36, "name": "Ohne Titel"}));
        engine.shut_down();
        drop(engine);
        let recovery = call(&home.start(), "l8.startReport", json!({}))["recovery"].clone();
        assert_eq!(recovery["path"].is_string(), enabled, "{recovery}");
        assert_eq!(recovery["project"], Value::Null);
    }
}

#[test]
fn a_crash_offers_the_newest_backup_even_if_it_was_not_noted_yet() {
    let home = Home::new();
    let engine = home.start();
    call(&engine, "comp.new", json!({"width": 64, "height": 36}));
    call(&engine, "file.autoSave", json!({}));
    engine.with(|backend| backend.session().unwrap().autosave_wait().unwrap()).unwrap().recv().unwrap();
    std::thread::sleep(Duration::from_millis(20));
    let newest = engine
        .with(|backend| {
            let session = backend.session().unwrap();
            session.execute("comp.new", json!({"width": 32, "height": 18})).unwrap();
            let path = session.autosave_now().unwrap();
            session.autosave.pending.as_ref().unwrap().join().unwrap();
            path
        })
        .unwrap()
        .recv()
        .unwrap();
    drop(engine);
    assert_eq!(call(&home.start(), "l8.startReport", json!({}))["recovery"]["path"], json!(newest));
}

#[test]
fn a_project_saved_after_the_backup_is_not_offered_again() {
    let home = Home::new();
    let engine = home.start();
    let project = home.path("Film.ecproj");
    call(&engine, "comp.new", json!({"width": 64, "height": 36}));
    call(&engine, "file.saveAs", json!({"path": project}));
    call(&engine, "comp.new", json!({"width": 32, "height": 18}));
    call(&engine, "file.autoSave", json!({}));
    engine.with(|backend| backend.session().unwrap().autosave_wait().unwrap()).unwrap().recv().unwrap();
    let backups = call(&engine, "l8.backups", json!({}));
    assert_eq!(backups["items"].as_array().unwrap().len(), 1);
    assert!(backups["items"][0]["bytes"].as_u64().unwrap() > 0);
    call(&engine, "file.save", json!({}));
    crash(engine);
    assert_eq!(call(&home.start(), "l8.startReport", json!({}))["recovery"], Value::Null);
}

#[test]
fn adopting_requires_the_opened_backup() {
    let home = Home::new();
    let engine = home.start();
    assert!(engine.call("l8.adoptBackup".into(), json!({"path": "other.ecproj", "project": null})).is_err());
}

#[test]
fn unsaved_work_is_backed_up_on_schedule_and_failures_are_reported() {
    let home = Home::new();
    let (sender, receiver) = mpsc::channel();
    let mut session = l8engine_host::session();
    let mut keeper = Keeper::attach(&mut session, &home.path("config"), Box::new(move |value| sender.send(value).unwrap()));
    session.execute("comp.new", json!({"width": 64, "height": 36})).unwrap();
    let mut pass = |session: &mut Session, minutes_ago: f64| {
        session.autosave.last = session.autosave.last.map(|last| last - minutes_ago * 60.0);
        keeper.due = Instant::now();
        keeper.tick(session);
    };
    pass(&mut session, 0.0);
    assert!(receiver.try_recv().is_err());
    pass(&mut session, 60.0);
    assert!(receiver.try_recv().is_err(), "a backup is only reported once it is written");
    while session.autosave.pending.as_ref().is_some_and(|write| !write.is_finished()) {
        std::thread::yield_now();
    }
    pass(&mut session, 0.0);
    let path = receiver.try_recv().unwrap()["path"].as_str().unwrap().to_owned();
    assert!(Path::new(&path).is_file());
    pass(&mut session, 0.0);
    assert!(receiver.try_recv().is_err());

    let blocked = home.path("blocked");
    std::fs::write(&blocked, "file").unwrap();
    session.prefs.auto_save.location = "custom".into();
    session.prefs.auto_save.folder = blocked.join("backups").to_string_lossy().into_owned();
    session.execute("comp.new", json!({"width": 32, "height": 18})).unwrap();
    pass(&mut session, 60.0);
    while session.autosave.pending.as_ref().is_some_and(|write| !write.is_finished()) {
        std::thread::yield_now();
    }
    pass(&mut session, 0.0);
    let error = receiver.try_iter().find_map(|report| report["error"].as_str().map(str::to_owned));
    assert!(error.is_some_and(|text| text.contains("auto-save failed")));
}

#[test]
fn settings_that_cannot_be_written_are_reported() {
    let home = Home::new();
    let engine = home.start();
    std::fs::remove_file(home.path("config/prefs.json")).unwrap();
    std::fs::create_dir_all(home.path("config/prefs.json/blocked")).unwrap();
    let error = engine.call("prefs.set".into(), json!({"key": "general.undoLevels", "value": 7})).unwrap_err();
    assert!(error.contains("Neustart"), "{error}");
    assert_eq!(call(&engine, "prefs.get", json!({"key": "general.undoLevels"})), json!(7));
    assert!(call(&engine, "shortcuts.list", json!({}))["count"].as_u64().unwrap() > 0);
    assert_eq!(call(&engine, "l8.storage", json!({}))["disk"]["unavailable"], json!(false));
}

#[test]
fn settings_files_are_written_whole_or_not_at_all() {
    let home = Home::new();
    let path = home.path("einstellungen.json");
    export_settings(&json!({"path": path, "settings": {"version": 1}})).unwrap();
    assert_eq!(serde_json::from_slice::<Value>(&std::fs::read(&path).unwrap()).unwrap(), json!({"version": 1}));
    assert!(export_settings(&json!({"path": "relativ.json", "settings": {}})).is_err());
    assert!(export_settings(&json!({"path": path, "settings": "text"})).is_err());
    assert!(export_settings(&json!({"path": home.path("fehlt/datei.json"), "settings": {}})).is_err());
    assert_eq!(std::fs::read_dir(home.folder.path()).unwrap().count(), 2);
}

#[test]
fn folders_are_checked_before_they_are_used() {
    let home = Home::new();
    let blocked = home.path("file");
    std::fs::write(&blocked, "").unwrap();
    assert!(check_folder("relative").is_err());
    assert!(check_folder("").is_err());
    assert!(check_folder(&blocked.join("cache").to_string_lossy()).is_err());
    let fresh = home.path("neu/cache");
    check_folder(&fresh.to_string_lossy()).unwrap();
    assert_eq!(std::fs::read_dir(fresh).unwrap().count(), 0);
}

#[test]
fn an_unusable_cache_folder_is_visible_and_clearing_keeps_foreign_files() {
    let home = Home::new();
    let engine = home.start();
    std::fs::create_dir_all(home.path("cache/audio")).unwrap();
    std::fs::write(home.path("cache/audio/a_48000.ecaf"), [0; 100]).unwrap();
    std::fs::write(home.path("cache/audio/urlaub.wav"), [0; 100]).unwrap();
    assert_eq!(call(&engine, "l8.storage", json!({}))["disk"]["bytes"], json!(100));
    let cleared = call(&engine, "l8.clearCaches", json!({}));
    assert_eq!((&cleared["disk"]["bytes"], &cleared["disk"]["unavailable"]), (&json!(0), &json!(false)));
    assert!(home.path("cache/audio/urlaub.wav").is_file());

    std::fs::write(home.path("file"), "").unwrap();
    call(&engine, "prefs.set", json!({"key": "disk.diskCacheFolder", "value": home.path("file/cache")}));
    assert_eq!(call(&engine, "l8.storage", json!({}))["disk"]["unavailable"], json!(true));
    call(&engine, "prefs.set", json!({"key": "disk.diskCacheEnabled", "value": false}));
    assert_eq!(call(&engine, "l8.storage", json!({}))["disk"]["unavailable"], json!(false));
}

#[test]
fn the_audio_cache_stays_within_its_share_and_drops_the_oldest_first() {
    let home = Home::new();
    let mut session = l8engine_host::session();
    session.prefs.disk.conformed_media_folder = home.path("audio").to_string_lossy().into_owned();
    session.prefs.disk.media_cache_folder = home.path("media").to_string_lossy().into_owned();
    std::fs::create_dir_all(home.path("audio")).unwrap();
    session.prefs.disk.disk_cache_max_gb = 1;
    let limit = audio_cache_limit(&session);
    for (name, age) in [("old.ecaf", 200), ("new.ecaf", 100)] {
        let file = std::fs::File::create(home.path("audio").join(name)).unwrap();
        file.set_len(limit * 3 / 4).unwrap();
        file.set_modified(SystemTime::now() - Duration::from_secs(age)).unwrap();
    }
    trim_audio_cache(&audio_cache_folders(&session), limit);
    assert!(!home.path("audio/old.ecaf").exists());
    assert!(home.path("audio/new.ecaf").exists());
}

fn shared_keys(engine: &Engine) -> Vec<(String, String, String)> {
    let hidden = ["view.", "window.", "app.", "help."];
    let works = |key: &str| ["view.zoomIn", "view.zoomOut", "view.grid"].contains(&key) || !hidden.iter().any(|prefix| key.starts_with(prefix));
    call(engine, "shortcuts.conflicts", json!({}))
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| ["command", "with", "keys"].map(|name| entry[name].as_str().unwrap().to_owned()))
        .filter(|[command, with, _]| works(command) && works(with))
        .map(|[command, with, keys]| (command, with, keys))
        .collect()
}

#[test]
fn clip_commands_keep_their_name_and_get_the_keys_of_this_editor() {
    let home = Home::new();
    let engine = home.start();
    let table = call(&engine, "shortcuts.list", json!({}));
    let commands = table["commands"].as_array().unwrap();
    for (id, key) in CLIP_KEYS {
        let rows: Vec<&Value> = commands.iter().filter(|row| row["key"] == json!(id)).collect();
        assert_eq!(rows.len(), 1, "{id}");
        assert!(rows[0]["keys"].as_array().unwrap().contains(&json!(key)), "{id}");
        assert_ne!(rows[0]["label"], json!(""), "{id}");
    }
}

#[test]
fn shipped_shortcut_presets_name_real_commands_and_are_free_of_conflicts() {
    let home = Home::new();
    let engine = home.start();
    assert_eq!(shared_keys(&engine), vec![]);
    for (name, text) in [
        ("Premiere Pro", include_str!("../../src/features/settings/shortcuts/premiere-preset.json")),
        ("After Effects", include_str!("../../src/features/settings/shortcuts/after-effects-preset.json")),
    ] {
        let preset: Value = serde_json::from_str(text).unwrap();
        call(&engine, "shortcuts.import", json!({"preset": preset}));
        let table = call(&engine, "shortcuts.list", json!({}));
        assert_eq!(table["preset"], json!(name));
        for (key, keys) in preset["overrides"].as_object().unwrap() {
            let row = table["commands"].as_array().unwrap().iter().find(|row| row["key"] == json!(key));
            assert_eq!(row.map(|row| &row["keys"]), Some(keys), "{key}");
        }
        assert_eq!(shared_keys(&engine), vec![]);
    }
}
