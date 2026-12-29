use super::accept::Package;
use super::commands::read_note;
use super::fonts::allows_embedding;
use super::manifest::{FontNote, FontReason, Note};
use super::pack::{Plan, fits, pack};
use super::progress::Progress;
use super::test_support::{accept_from, backend, exec, font, listing, message, pack_to, picture, plan, source, tone, write};
use super::{DISK_FULL, Failure, PACKAGE_EXTENSION, require_space, write_failure};
use l8engine_automation::Backend;
use l8engine_engine::project::{ItemId, ItemKind, Project};
use l8engine_engine::time::Tick;
use serde_json::{Value, json};
use std::cell::Cell;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

const TIMES: [f64; 3] = [0.0, 0.1, 0.3];
const SWAP_RED_AND_BLUE: &str = "LUT_3D_SIZE 2\n0 0 0\n0 0 1\n0 1 0\n0 1 1\n1 0 0\n1 0 1\n1 1 0\n1 1 1\n";

fn note() -> Note {
    Note { from: "Anna".into(), status: "Schnitt fertig\nTon fehlt".into(), open: "Abspann".into(), contact: "Ben".into() }
}

fn import(backend: &mut Backend, params: Value) -> u64 {
    let result = exec(backend, "file.import", params);
    result["items"][0].as_u64().unwrap_or_else(|| panic!("{result}"))
}

fn add(backend: &mut Backend, item: u64) {
    exec(backend, "layer.addItem", json!({"item": item}));
}

fn frames(backend: &mut Backend) -> Vec<Vec<u8>> {
    let session = backend.session().unwrap();
    let comp = session.active_comp_id().unwrap();
    TIMES.iter().map(|time| session.render_rgba8(comp, Tick::from_seconds_f64(*time), 0).unwrap().2).collect()
}

fn movie(folder: &Path) -> String {
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 64, "height": 36, "duration": 0.5, "frameRate": 30}));
    exec(&mut backend, "layer.newSolid", json!({"color": "#2060ff"}));
    exec(&mut backend, "prop.addKey", json!({"path": "transform/opacity", "value": 0, "time": 0}));
    exec(&mut backend, "prop.addKey", json!({"path": "transform/opacity", "value": 100, "time": 0.4}));
    let path = folder.join("Müller Größe.mp4").to_string_lossy().into_owned();
    exec(&mut backend, "renderQueue.export", json!({"outputs": [{"format": "h264", "output": path}], "wait": true}));
    path
}

fn full_project(folder: &Path, family: &str) -> Backend {
    let mut backend = backend();
    let project = folder.join("Mein Film.ecproj");
    write(&folder.join("Schriften/Hausschrift.ttf"), &font(family, 0));
    exec(&mut backend, "file.saveAs", json!({"path": project}));
    exec(&mut backend, "file.open", json!({"path": project}));
    exec(&mut backend, "comp.new", json!({"name": "Innen", "width": 64, "height": 36, "duration": 0.5, "frameRate": 30}));
    let inner = exec(&mut backend, "comp.info", json!({}))["id"].clone();
    let video = import(&mut backend, json!({"paths": [movie(folder)]}));
    add(&mut backend, video);
    let first = import(&mut backend, json!({"paths": [picture(&folder.join("a/Bild ü.png"), [200, 20, 20, 160])]}));
    add(&mut backend, first);
    exec(&mut backend, "effect.apply", json!({"effect": "ec.utility.applylut"}));
    let lut = write(&folder.join("Farben/Look.cube"), SWAP_RED_AND_BLUE.as_bytes());
    exec(&mut backend, "prop.set", json!({"path": "effects/#1/lut", "value": lut}));
    exec(&mut backend, "comp.new", json!({"name": "Haupt", "width": 64, "height": 36, "duration": 0.5, "frameRate": 30}));
    exec(&mut backend, "layer.addItem", json!({"item": inner}));
    let sound = import(&mut backend, json!({"paths": [write(&folder.join("Ton/Ton.wav"), &tone())]}));
    add(&mut backend, sound);
    let second = import(&mut backend, json!({"paths": [picture(&folder.join("b/Bild ü.png"), [10, 200, 10, 90])]}));
    add(&mut backend, second);
    exec(&mut backend, "effect.apply", json!({"effect": "ec.blur.gaussian"}));
    exec(&mut backend, "file.setProxy", json!({"items": [second], "path": picture(&folder.join("Proxy/klein.png"), [250, 250, 0, 90])}));
    exec(&mut backend, "file.useProxy", json!({"items": [second], "on": false}));
    for frame in 0..3u8 {
        picture(&folder.join(format!("Folge/bild_{frame:03}.png")), [frame * 80, 0, 200, 60]);
    }
    let sequence = import(&mut backend, json!({"paths": [folder.join("Folge/bild_000.png")], "sequence": true}));
    add(&mut backend, sequence);
    exec(&mut backend, "layer.newText", json!({"text": "ABC"}));
    exec(&mut backend, "layer.setText", json!({"font": family, "size": 14}));
    import(&mut backend, json!({"paths": [picture(&folder.join("unbenutzt.png"), [1, 2, 3, 255])]}));
    backend
}

fn package(folder: &Path) -> PathBuf {
    folder.join(format!("Übergabe.{PACKAGE_EXTENSION}"))
}

#[test]
fn a_full_project_renders_the_same_pixels_after_its_sources_are_gone() {
    let desk = tempfile::tempdir().unwrap();
    let studio = desk.path().join("Studio Anna Ä");
    std::fs::create_dir(&studio).unwrap();
    let mut backend = full_project(&studio, "Handover Full Test");
    let before = frames(&mut backend);
    assert!(before[0] != before[2], "the video moves");

    let everything = plan(&mut backend, false);
    let used = plan(&mut backend, true);
    assert_eq!((everything.unused, used.unused, everything.files.len() - used.files.len()), (0, 1, 1));
    assert_eq!((used.missing.as_slice(), used.fonts.as_slice()), (&[][..], &[][..]));
    let names: Vec<&str> = used.files.iter().map(|file| file.entry.rsplit('/').next().unwrap()).collect();
    for name in ["Müller Größe.mp4", "Look.cube", "Ton.wav", "klein.png", "bild_000.png", "bild_002.png", "Hausschrift.ttf"] {
        assert!(names.contains(&name), "{name}: {names:?}");
    }
    assert_eq!(names.iter().filter(|name| **name == "Bild ü.png").count(), 2, "equal names stay apart");

    let target = package(desk.path());
    assert_eq!(pack_to(&used, note(), &target).unwrap(), std::fs::metadata(&target).unwrap().len());
    let raw = String::from_utf8_lossy(&std::fs::read(&target).unwrap()).into_owned();
    assert!(!raw.contains("Studio Anna") && !raw.contains(desk.path().file_name().unwrap().to_str().unwrap()), "no source folder in the package");
    drop(backend);
    std::fs::remove_dir_all(&studio).unwrap();

    let home = desk.path().join("Büro Ben");
    std::fs::create_dir(&home).unwrap();
    let document = accept_from(&target, &home).unwrap();
    assert_eq!(document, home.join("Mein Film").join("Mein Film.ecproj"));
    assert_eq!(listing(&home), ["Mein Film"]);
    let mut opened = super::test_support::backend();
    exec(&mut opened, "file.open", json!({"path": document}));
    assert_eq!(exec(&mut opened, "comp.info", json!({}))["name"], "Haupt", "the open composition is kept");
    exec(&mut opened, "footage.check", json!({"wait": true}));
    assert_eq!(exec(&mut opened, "file.findMissing", json!({}))["items"], json!([]));
    assert!(frames(&mut opened) == before, "pixels differ");
    let handed = read_note(&document).unwrap();
    assert!(serde_json::to_value(&handed).unwrap()["note"] == serde_json::to_value(note()).unwrap());

    let again = package(&home);
    let back = plan(&mut opened, true);
    assert_eq!((back.files.len(), back.missing.len()), (used.files.len(), 0));
    pack_to(&back, Note::default(), &again).unwrap();
    let returned = accept_from(&again, &home).unwrap();
    assert_eq!(returned, home.join("Mein Film 2").join("Mein Film.ecproj"), "never over the first version");
    exec(&mut opened, "file.open", json!({"path": returned}));
    assert!(frames(&mut opened) == before, "pixels differ after returning");
}

#[test]
fn a_font_next_to_the_project_is_loaded_with_it() {
    let desk = tempfile::tempdir().unwrap();
    let family = "Handover Folder Test";
    let mut backend = backend();
    let document = desk.path().join("Film.ecproj");
    exec(&mut backend, "file.saveAs", json!({"path": document}));
    assert!(l8engine_engine::text::resolve(family, "Regular").missing);
    write(&desk.path().join("Schriften/1/Haus.ttf"), &font(family, 0));
    exec(&mut backend, "file.open", json!({"path": document}));
    assert!(!l8engine_engine::text::resolve(family, "Regular").missing);
}

#[test]
fn fonts_are_only_packed_when_their_license_bits_allow_it() {
    for (bits, allowed) in [(0, true), (8, true), (0x108, true), (2, false), (4, false), (0x200, false), (0x208, false), (0xC, true)] {
        assert_eq!(allows_embedding(bits), allowed, "{bits:#x}");
    }
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    let document = desk.path().join("Film.ecproj");
    write(&desk.path().join("Schriften/gesperrt.ttf"), &font("Handover Locked Test", 2));
    exec(&mut backend, "file.saveAs", json!({"path": document}));
    exec(&mut backend, "file.open", json!({"path": document}));
    exec(&mut backend, "comp.new", json!({"width": 64, "height": 36}));
    for family in ["Handover Locked Test", "Handover Unknown Test", "Inter"] {
        exec(&mut backend, "layer.newText", json!({"text": "ABC"}));
        exec(&mut backend, "layer.setText", json!({"font": family}));
    }
    let plan = plan(&mut backend, true);
    assert!(plan.files.is_empty());
    let expected = [("Handover Locked Test", FontReason::License), ("Handover Unknown Test", FontReason::Missing)];
    assert_eq!(plan.fonts, expected.map(|(family, reason)| FontNote { family: family.into(), reason }));
}

#[test]
fn stabilizer_results_survive_the_new_paths() {
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"name": "A", "width": 64, "height": 36, "duration": 0.5, "frameRate": 30}));
    let item = import(&mut backend, json!({"paths": [movie(desk.path())]}));
    add(&mut backend, item);
    exec(&mut backend, "effect.apply", json!({"effect": "ec.distort.warpstabilizer"}));
    exec(&mut backend, "warp.analyze", json!({"wait": true}));
    let analysis = |project: &Project| -> Vec<String> {
        let mut found = vec![];
        super::references::each_property(&mut project.clone(), &mut |property| {
            if property.match_id == "analysis"
                && let l8engine_engine::keyframe::Value::Str(text) = &property.value
            {
                found.push(text.clone());
            }
        });
        found
    };
    let before = analysis(&backend.session().unwrap().project);
    assert!(before.len() == 1 && !before[0].is_empty(), "analysed");
    let target = package(desk.path());
    pack_to(&plan(&mut backend, true), Note::default(), &target).unwrap();
    let home = desk.path().join("Neu");
    std::fs::create_dir(&home).unwrap();
    let document = accept_from(&target, &home).unwrap();
    exec(&mut backend, "file.open", json!({"path": document}));
    exec(&mut backend, "layer.newNull", json!({}));
    assert_eq!(analysis(&backend.session().unwrap().project), before, "the first edit keeps the analysis");
}

#[test]
fn models_bring_their_textures_even_from_sibling_folders() {
    let desk = tempfile::tempdir().unwrap();
    let studio = desk.path().join("Quelle");
    picture(&studio.join("texturen/Holz.png"), [120, 80, 20, 255]);
    write(&studio.join("modell/quad.mtl"), b"newmtl Holz\nmap_Kd ../texturen/Holz.png\nnewmtl Weg\nmap_Kd ../texturen/Weg.png\n");
    let object = "mtllib quad.mtl\nv -1 -1 0\nv 1 -1 0\nv 1 1 0\nv -1 1 0\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nusemtl Holz\nf 1/1 2/2 3/3 4/4\n";
    let model = write(&studio.join("modell/Tisch.obj"), object.as_bytes());
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 64, "height": 64, "duration": 0.5}));
    exec(&mut backend, "layer.newModel", json!({"path": model}));
    let before = frames(&mut backend);
    assert!(before[0].as_chunks::<4>().0.iter().any(|pixel| pixel[0] > 60), "the model is visible");
    let plan = plan(&mut backend, true);
    let entries: Vec<&str> = plan.files.iter().map(|file| file.entry.as_str()).collect();
    assert_eq!(entries, ["Medien/1/0/Tisch.obj", "Medien/1/texturen/Holz.png", "Medien/1/0/quad.mtl"]);
    assert_eq!(plan.missing, ["Weg.png"]);
    let target = package(desk.path());
    pack_to(&plan, Note::default(), &target).unwrap();
    std::fs::remove_dir_all(&studio).unwrap();
    let document = accept_from(&target, desk.path()).unwrap();
    let mut opened = super::test_support::backend();
    exec(&mut opened, "file.open", json!({"path": document}));
    assert!(frames(&mut opened) == before);
}

#[test]
fn color_files_travel_with_everything_they_reference() {
    let desk = tempfile::tempdir().unwrap();
    let studio = desk.path().join("Quelle_LUT_3D");
    let lut = write(&studio.join("luts/Sony_LUT_709.cube"), SWAP_RED_AND_BLUE.as_bytes());
    let config = "ocio_profile_version: 2\nsearch_path: ../luts\nroles:\n  scene_linear: lin\ncolorspaces:\n  - !<ColorSpace>\n    name: lin\n  - !<ColorSpace>\n    name: swapped\n    from_scene_reference: !<GroupTransform>\n      children:\n        - !<FileTransform> {src: Sony_LUT_709.cube}\n        - !<FileTransform> {src: fehlt.cube}\n";
    let config = write(&studio.join("ocio/config.ocio"), config.as_bytes());
    for (effect, path, file) in [("ec.utility.applylut", "lut", &lut), ("ec.color.ociofile", "file", &lut), ("ec.color.ociocolorspace", "configFile", &config)]
    {
        let mut backend = backend();
        exec(&mut backend, "comp.new", json!({"width": 16, "height": 16, "duration": 0.5}));
        exec(&mut backend, "layer.newSolid", json!({"color": "#ff4010"}));
        let plain = frames(&mut backend);
        exec(&mut backend, "effect.apply", json!({"effect": effect}));
        exec(&mut backend, "prop.set", json!({"path": format!("effects/#1/{path}"), "value": file}));
        if path == "configFile" {
            exec(&mut backend, "prop.set", json!({"path": "effects/#1/config", "value": 1}));
            exec(&mut backend, "prop.set", json!({"path": "effects/#1/sourceName", "value": "lin"}));
            exec(&mut backend, "prop.set", json!({"path": "effects/#1/destinationName", "value": "swapped"}));
        }
        let before = frames(&mut backend);
        assert!(before != plain, "{effect} changes the picture");
        let plan = plan(&mut backend, true);
        assert_eq!(plan.missing, if path == "configFile" { vec!["fehlt.cube"] } else { vec![] }, "{effect}");
        let target = package(desk.path());
        pack_to(&plan, Note::default(), &target).unwrap();
        let hidden = desk.path().join("weg");
        std::fs::rename(&studio, &hidden).unwrap();
        let home = tempfile::tempdir().unwrap();
        let document = accept_from(&target, home.path()).unwrap();
        exec(&mut backend, "file.open", json!({"path": document}));
        assert!(frames(&mut backend) == before, "{effect}");
        std::fs::rename(&hidden, &studio).unwrap();
    }
}

#[test]
fn packed_fonts_follow_the_project_to_another_folder() {
    let desk = tempfile::tempdir().unwrap();
    let family = "Handover Moving Test";
    let mut backend = backend();
    let document = desk.path().join("Film.ecproj");
    write(&desk.path().join("Schriften/1/Haus.ttf"), &font(family, 0));
    write(&desk.path().join("Schriften/2/Haus.ttf"), &font("Handover Unused Test", 0));
    exec(&mut backend, "file.saveAs", json!({"path": document}));
    exec(&mut backend, "file.open", json!({"path": document}));
    exec(&mut backend, "comp.new", json!({"width": 64, "height": 36}));
    exec(&mut backend, "layer.newText", json!({"text": "ABC"}));
    exec(&mut backend, "layer.setText", json!({"font": family}));
    let moved = desk.path().join("Neu");
    std::fs::create_dir(desk.path().join("Kopie")).unwrap();
    write(&moved.join("Schriften/1/Haus.ttf"), b"another project's font");
    for _ in 0..2 {
        exec(&mut backend, "file.open", json!({"path": document}));
        exec(&mut backend, "comp.new", json!({"width": 64, "height": 36}));
        exec(&mut backend, "layer.newText", json!({"text": "ABC"}));
        exec(&mut backend, "layer.setText", json!({"font": family}));
        exec(&mut backend, "file.saveCopy", json!({"path": desk.path().join("Kopie/Film.ecproj")}));
        exec(&mut backend, "file.saveAs", json!({"path": moved.join("Film.ecproj")}));
    }
    assert_eq!(listing(&desk.path().join("Kopie/Schriften")), ["1"]);
    assert_eq!(listing(&moved.join("Schriften")), ["1", "2"]);
    assert!(std::fs::read(moved.join("Schriften/2/Haus.ttf")).unwrap() == font(family, 0));
}

#[test]
fn an_older_backup_saved_elsewhere_brings_the_fonts_of_its_project() {
    let desk = tempfile::tempdir().unwrap();
    let family = "Handover Backup Test";
    let mut backend = backend();
    let document = desk.path().join("Film.ecproj");
    write(&desk.path().join("Schriften/1/Haus.ttf"), &font(family, 0));
    exec(&mut backend, "file.saveAs", json!({"path": document}));
    exec(&mut backend, "file.open", json!({"path": document}));
    exec(&mut backend, "comp.new", json!({"width": 64, "height": 36}));
    exec(&mut backend, "layer.newText", json!({"text": "ABC"}));
    exec(&mut backend, "layer.setText", json!({"font": family}));
    let backup = desk.path().join("L8 Engine Auto-Save/Film auto-save 1.ecproj");
    std::fs::create_dir(backup.parent().unwrap()).unwrap();
    exec(&mut backend, "file.saveCopy", json!({"path": backup}));
    std::fs::remove_dir_all(backup.with_file_name("Schriften")).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(20));
    exec(&mut backend, "file.save", json!({}));
    let copied = |name: &str| std::fs::read(desk.path().join(name).join("Schriften/1/Haus.ttf")).is_ok_and(|bytes| bytes == font(family, 0));
    exec(&mut backend, "file.open", json!({"path": backup}));
    std::fs::create_dir(desk.path().join("Direkt")).unwrap();
    exec(&mut backend, "file.saveCopy", json!({"path": desk.path().join("Direkt/Film.ecproj")}));
    assert!(copied("Direkt"), "a backup opened on its own finds the fonts too");
    let adopted = crate::preferences::dispatch(&mut backend, "l8.adoptBackup", &json!({"path": backup, "project": document})).unwrap().unwrap();
    assert_eq!(adopted["projectNewer"], json!(true));
    let elsewhere = desk.path().join("Neu/Film.ecproj");
    std::fs::create_dir(elsewhere.parent().unwrap()).unwrap();
    exec(&mut backend, "file.saveAs", json!({"path": elsewhere}));
    assert!(copied("Neu"));
}

#[test]
fn projects_beyond_the_limits_of_the_reader_are_refused_before_packing() {
    let (entries, listed, project) = (super::archive::MAX_ENTRIES - 2, super::manifest::MAX_MANIFEST_BYTES, super::accept::MAX_PROJECT_BYTES);
    assert!(fits(entries, listed, project));
    assert!(!fits(entries + 1, 0, 0) && !fits(0, listed + 1, 0) && !fits(0, 0, project + 1));
}

#[test]
fn missing_files_are_listed_and_stay_relinkable_by_name() {
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    let path = picture(&desk.path().join("weg.png"), [1, 2, 3, 255]);
    let item = import(&mut backend, json!({"paths": [path]}));
    add(&mut backend, item);
    std::fs::remove_file(&path).unwrap();
    let plan = plan(&mut backend, true);
    assert_eq!((plan.files.len(), plan.missing.as_slice()), (0, ["weg.png".to_string()].as_slice()));
    let target = package(desk.path());
    pack_to(&plan, Note::default(), &target).unwrap();
    assert_eq!(Package::open(&target).unwrap().manifest.missing, ["weg.png"]);
    let document = accept_from(&target, desk.path()).unwrap();
    let project = Project::from_json(&std::fs::read_to_string(document).unwrap()).unwrap();
    let Some(ItemKind::Footage(footage)) = project.item(ItemId(item)).map(|item| &item.kind) else { panic!("footage expected") };
    assert_eq!((footage.path.as_str(), footage.missing), ("weg.png", true));
}

#[test]
fn effect_texts_that_look_like_paths_stay_as_written() {
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 64, "height": 36}));
    exec(&mut backend, "layer.newSolid", json!({"color": "#ff0000"}));
    exec(&mut backend, "effect.apply", json!({"effect": "ec.obsolete.basictext"}));
    exec(&mut backend, "prop.set", json!({"path": "effects/#1/text", "value": "// Kapitel 1"}));
    let plan = plan(&mut backend, true);
    assert!(plan.missing.is_empty(), "{:?}", plan.missing);
    let target = package(desk.path());
    pack_to(&plan, Note::default(), &target).unwrap();
    let document = accept_from(&target, desk.path()).unwrap();
    assert!(std::fs::read_to_string(document).unwrap().contains("// Kapitel 1"));
}

#[test]
fn an_empty_project_can_be_handed_over_with_only_a_note() {
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    let target = package(desk.path());
    pack_to(&plan(&mut backend, true), note(), &target).unwrap();
    let document = accept_from(&target, desk.path()).unwrap();
    assert_eq!(document.file_name().unwrap(), "Unbenanntes Projekt.ecproj");
    exec(&mut backend, "file.open", json!({"path": document}));
}

#[test]
fn cancelling_leaves_nothing_behind_and_keeps_an_older_package() {
    let desk = tempfile::tempdir().unwrap();
    let media = desk.path().join("Medien");
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    let item = import(&mut backend, json!({"paths": [write(&media.join("Ton.wav"), &tone())]}));
    add(&mut backend, item);
    let plan = plan(&mut backend, true);
    let target = package(desk.path());
    pack_to(&plan, Note::default(), &target).unwrap();
    let older = std::fs::read(&target).unwrap();
    let stop = AtomicBool::new(true);
    assert!(matches!(pack(&plan, note(), &target, &mut Progress::new(&stop, &|_, _| {})), Err(Failure::Cancelled)));
    assert!(std::fs::read(&target).unwrap() == older);
    assert_eq!(listing(desk.path()), ["Medien", "Übergabe.l8pack"]);

    let home = desk.path().join("Ziel");
    std::fs::create_dir(&home).unwrap();
    let stopped = Package::open(&target).unwrap().accept(&home, &mut Progress::new(&stop, &|_, _| {}));
    assert!(matches!(stopped, Err(Failure::Cancelled)));
    assert!(listing(&home).is_empty());
    stop.store(false, Ordering::Relaxed);
    assert!(Package::open(&target).unwrap().accept(&home, &mut Progress::new(&stop, &|_, _| {})).is_ok());
}

#[test]
fn a_file_that_changes_while_packing_stops_the_package() {
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    let path = write(&desk.path().join("Ton.wav"), &tone());
    let item = import(&mut backend, json!({"paths": [path]}));
    add(&mut backend, item);
    let plan = plan(&mut backend, true);
    let target = package(desk.path());
    let reports = Cell::new(0);
    let report = |_: u64, _: u64| {
        if reports.replace(reports.get() + 1) == 1 {
            std::fs::OpenOptions::new().append(true).open(&path).and_then(|mut file| std::io::Write::write_all(&mut file, b"more")).unwrap();
        }
    };
    let stop = AtomicBool::new(false);
    let mut progress = Progress::new(&stop, &report);
    std::thread::sleep(std::time::Duration::from_millis(120));
    assert!(message(pack(&plan, Note::default(), &target, &mut progress)).contains("„Ton.wav“ wurde während des Packens geändert"));
    assert_eq!(listing(desk.path()), ["Ton.wav"]);
}

#[test]
fn a_file_that_disappears_before_packing_is_named() {
    let desk = tempfile::tempdir().unwrap();
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    let path = write(&desk.path().join("Ton.wav"), &tone());
    let item = import(&mut backend, json!({"paths": [path]}));
    add(&mut backend, item);
    let plan = Plan::new(&source(&mut backend), true).unwrap();
    std::fs::remove_file(path).unwrap();
    let error = message(pack_to(&plan, Note::default(), &package(desk.path())));
    assert!(error.contains("„Ton.wav“ konnte nicht gelesen werden"), "{error}");
    assert!(listing(desk.path()).is_empty());
}

#[test]
fn deep_target_folders_beyond_the_classic_windows_limit_work() {
    let desk = tempfile::tempdir().unwrap();
    let deep = (0..6).fold(desk.path().to_path_buf(), |path, _| path.join("Ordner mit einem langen Namen ".repeat(2).trim_end()));
    std::fs::create_dir_all(&deep).unwrap();
    assert!(deep.as_os_str().len() > 300);
    let mut backend = backend();
    exec(&mut backend, "comp.new", json!({"width": 16, "height": 16}));
    let item = import(&mut backend, json!({"paths": [picture(&desk.path().join("Bild.png"), [200, 100, 50, 255])]}));
    add(&mut backend, item);
    let before = frames(&mut backend);
    let target = deep.join("Film.l8pack");
    pack_to(&plan(&mut backend, true), Note::default(), &target).unwrap();
    let document = accept_from(&target, &deep).unwrap();
    exec(&mut backend, "file.open", json!({"path": document}));
    assert!(frames(&mut backend) == before);
}

#[test]
fn a_full_disk_is_named_before_and_while_writing() {
    let folder = std::env::temp_dir();
    assert!(require_space(&folder, 0).is_ok());
    assert_eq!(message(require_space(&folder, u64::MAX)), DISK_FULL);
    assert_eq!(message::<()>(Err(write_failure(&std::io::ErrorKind::StorageFull.into()))), DISK_FULL);
}

#[test]
#[ignore = "writes about 14 GB"]
fn files_beyond_four_gigabytes_are_packed_and_unpacked() {
    const SIZE: u64 = (4 << 30) + 12_345;
    let desk = tempfile::tempdir().unwrap();
    let large = desk.path().join("Quelle.mp4");
    let mut file = std::fs::File::create(&large).unwrap();
    file.set_len(SIZE).unwrap();
    std::io::Seek::seek(&mut file, std::io::SeekFrom::End(-4)).unwrap();
    std::io::Write::write_all(&mut file, b"ende").unwrap();
    drop(file);
    let mut project = super::test_support::footage_project(large.to_str().unwrap());
    let small = picture(&desk.path().join("danach.png"), [1, 2, 3, 255]);
    let other = super::test_support::first_footage(&super::test_support::footage_project(&small)).clone();
    project.add_item("danach", Default::default(), None, ItemKind::Footage(other));
    let mut backend = backend();
    backend.session().unwrap().replace_project(project, None);
    let target = package(desk.path());
    assert!(pack_to(&plan(&mut backend, false), Note::default(), &target).unwrap() > SIZE);
    let document = accept_from(&target, desk.path()).unwrap();
    let unpacked = document.with_file_name("Medien").join("1").join("Quelle.mp4");
    assert_eq!(std::fs::metadata(&unpacked).unwrap().len(), SIZE);
    let mut end = vec![];
    let mut file = std::fs::File::open(unpacked).unwrap();
    std::io::Seek::seek(&mut file, std::io::SeekFrom::End(-4)).unwrap();
    std::io::Read::read_to_end(&mut file, &mut end).unwrap();
    assert_eq!(end, b"ende");
    assert_eq!(std::fs::read(document.with_file_name("Medien").join("2").join("danach.png")).unwrap(), std::fs::read(small).unwrap());
}

#[test]
fn notes_are_trimmed_to_a_readable_size() {
    let note = Note { from: format!("  Anna\n{}", "x".repeat(500)), status: "a\u{7}\nb".into(), ..Note::default() }.cleaned();
    assert_eq!(note.from.chars().count(), 200);
    assert!(note.from.starts_with("Annax"));
    assert_eq!(note.status, "a\nb");
}
