use super::support::*;
use crate::collab::guest::Phase;
use crate::collab::protocol::{End, Role};
use crate::l8engine::Engine;
use crate::undo_run::{ANSWER_LABEL, UndoRun};
use l8engine_engine::project::LayerId;
use serde_json::{Value, json};
use std::time::Instant;

#[test]
fn a_guest_follows_the_name_of_the_project_but_never_learns_its_folder() {
    let folder = tempfile::tempdir().unwrap();
    let engine = studio();
    let host = host(&engine);
    let (_guest_engine, guest) = join(&host, "Ben");
    assert_eq!(guest.project(), "Unbenanntes Projekt");
    must(&engine, "file.saveAs", json!({"path": folder.path().join("Größe 🎬.ecproj")}));
    eventually("der neue Name kommt an", || guest.project() == "Größe 🎬");
}

#[test]
fn guests_see_the_project_and_both_sides_edit_it() {
    let host_engine = studio();
    let first = layer(&host_engine, "Titel");
    let host = host(&host_engine);
    let (engine, guest) = join(&host, "Ben");
    settled(&host_engine, &[&engine]);
    assert_eq!(names(&engine), ["Titel"]);
    set(&engine, first, "transform/opacity", json!(40)).unwrap();
    assert_eq!((opacity(&engine, first), opacity(&host_engine, first)), (40.0, 40.0));
    set(&host_engine, first, "transform/opacity", json!(70)).unwrap();
    let second = layer(&engine, "Vom Gast");
    settled(&host_engine, &[&engine]);
    assert_eq!(opacity(&engine, first), 70.0);
    assert!(names(&host_engine).contains(&"Vom Gast".to_string()));
    let summary = must(&engine, "project.summary", json!({}));
    assert_eq!((&summary["selectedLayers"], &summary["dirty"]), (&json!([second]), &json!(false)));
    assert_ne!(must(&host_engine, "project.summary", json!({}))["selectedLayers"], json!([second]));
    assert_eq!(host.people().iter().map(|person| person.name.as_str()).collect::<Vec<_>>(), ["Anna", "Ben"]);
    assert!(active(&guest));
}

#[test]
fn different_values_of_one_layer_both_survive_and_the_last_wins_on_the_same_value() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let ((anna, _a), (ben, _b)) = (join(&host, "A"), join(&host, "B"));
    std::thread::scope(|scope| {
        scope.spawn(|| (0..40).for_each(|step| drop(set(&anna, shared, "transform/opacity", json!(step)).unwrap())));
        scope.spawn(|| (0..40).for_each(|step| drop(set(&ben, shared, "transform/rotation", json!(step)).unwrap())));
        scope.spawn(|| (0..40).for_each(|step| drop(set(&host_engine, shared, "transform/position", json!([step, step])).unwrap())));
    });
    settled(&host_engine, &[&anna, &ben]);
    assert_eq!((opacity(&host_engine, shared), value(&host_engine, shared, "transform/rotation")), (39.0, json!(39.0)));
    set(&anna, shared, "transform/opacity", json!(10)).unwrap();
    set(&ben, shared, "transform/opacity", json!(20)).unwrap();
    settled(&host_engine, &[&anna, &ben]);
    assert_eq!(opacity(&anna, shared), 20.0);
}

#[test]
fn undo_takes_back_only_your_own_steps() {
    let host_engine = studio();
    let (one, two) = (layer(&host_engine, "Eins"), layer(&host_engine, "Zwei"));
    let host = host(&host_engine);
    let ((anna, _a), (ben, _b)) = (join(&host, "A"), join(&host, "B"));
    set(&anna, one, "transform/opacity", json!(10)).unwrap();
    set(&ben, one, "transform/rotation", json!(45)).unwrap();
    set(&host_engine, two, "transform/opacity", json!(30)).unwrap();
    set(&ben, two, "transform/rotation", json!(90)).unwrap();
    settled(&host_engine, &[&anna, &ben]);
    must(&anna, "edit.undo", json!({}));
    settled(&host_engine, &[&anna, &ben]);
    assert_eq!((opacity(&ben, one), value(&ben, one, "transform/rotation"), opacity(&ben, two)), (100.0, json!(45.0), 30.0));
    must(&host_engine, "edit.undo", json!({}));
    settled(&host_engine, &[&anna, &ben]);
    assert_eq!((opacity(&ben, two), value(&ben, two, "transform/rotation")), (100.0, json!(90.0)));
    must(&anna, "edit.redo", json!({}));
    must(&host_engine, "edit.redo", json!({}));
    settled(&host_engine, &[&anna, &ben]);
    assert_eq!((opacity(&ben, one), opacity(&ben, two)), (10.0, 30.0));
    let can_undo = |engine: &Engine| {
        must(engine, "command.list", json!({})).as_array().unwrap().iter().any(|command| command["id"] == "edit.undo" && command["enabled"] == true)
    };
    assert!(can_undo(&anna) && can_undo(&ben));
    must(&ben, "edit.undo", json!({}));
    must(&ben, "edit.undo", json!({}));
    eventually("Bens Verlauf ist leer", || !can_undo(&ben));
    assert!(can_undo(&anna));
}

#[test]
fn a_foreign_change_to_a_large_layer_costs_nobody_their_steps() {
    let host_engine = studio();
    let large = must(&host_engine, "layer.newText", json!({"text":"x".repeat(1 << 20)}))["layer"].as_u64().unwrap();
    let (one, two) = (layer(&host_engine, "Eins"), layer(&host_engine, "Zwei"));
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    for step in 1..=10 {
        set(&host_engine, one, "transform/opacity", json!(step)).unwrap();
        set(&anna, two, "transform/opacity", json!(step)).unwrap();
    }
    set(&anna, large, "transform/opacity", json!(50)).unwrap();
    set(&host_engine, large, "transform/rotation", json!(45)).unwrap();
    settled(&host_engine, &[&anna]);
    let held = host_engine.with(|backend| {
        let session = backend.session().unwrap();
        let states: Vec<_> = session.history.undo.iter().map(|(_, state)| state).chain([&session.project]).collect();
        states.windows(2).map(|pair| l8engine_engine::project::limits::copied_objects(pair[0], pair[1])).collect::<Vec<_>>()
    });
    let held = held.unwrap().recv().unwrap();
    let whole = (1 << 20) / 256;
    assert!(held.len() > 10 && held.iter().sum::<usize>() < 3 * whole, "{held:?}");
    for _ in 0..11 {
        must(&host_engine, "edit.undo", json!({}));
        must(&anna, "edit.undo", json!({}));
    }
    settled(&host_engine, &[&anna]);
    assert_eq!((opacity(&anna, one), opacity(&host_engine, two), opacity(&host_engine, large)), (100.0, 100.0, 100.0));
    assert_eq!(value(&anna, large, "transform/rotation"), json!(0.0));
}

#[test]
fn undoing_a_new_layer_keeps_it_once_someone_else_worked_on_it() {
    let host_engine = studio();
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    let made = layer(&host_engine, "Vom Gastgeber");
    settled(&host_engine, &[&anna]);
    set(&anna, made, "transform/opacity", json!(12)).unwrap();
    must(&host_engine, "edit.undo", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!((names(&anna), opacity(&anna, made)), (vec!["Vom Gastgeber".to_string()], 12.0));
}

#[test]
fn editing_a_layer_someone_just_deleted_says_so_and_changes_nothing() {
    let host_engine = studio();
    let doomed = layer(&host_engine, "Weg");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    must(&anna, "layer.select", json!({"layers":[doomed]}));
    must(&host_engine, "edit.clear", json!({"layers":[doomed]}));
    let error = set(&anna, doomed, "transform/opacity", json!(5)).unwrap_err();
    assert_eq!(error, "Das hat gerade jemand anderes gelöscht.");
    settled(&host_engine, &[&anna]);
    assert_eq!(must(&anna, "project.summary", json!({}))["selectedLayers"], json!([]));
    must(&host_engine, "edit.undo", json!({}));
    settled(&host_engine, &[&anna]);
    set(&anna, doomed, "transform/opacity", json!(5)).unwrap();
}

#[test]
fn the_editor_update_of_a_guest_carries_the_hosts_answer_or_error() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    let update = |command: &str, params: Value| must(&anna, "l8.editorUpdate", json!({"command":command,"params":params,"render":false,"bindings":false}));
    let done = update("prop.set", json!({"layer":shared,"path":"transform/opacity","value":33}));
    assert_eq!((&done["commandSucceeded"], &done["error"]), (&json!(true), &Value::Null));
    assert_eq!(opacity(&host_engine, shared), 33.0);
    let refused = update("file.saveAs", json!({"path":"C:/x.ecproj"}));
    assert_eq!(refused["commandSucceeded"], json!(false));
    assert!(refused["error"].as_str().unwrap().contains("Gastgeber"), "{refused}");
    let view = update("time.set", json!({"time":2}));
    assert_eq!(view["snapshot"]["project"]["time"], json!(2.0));
    assert_eq!(must(&host_engine, "project.summary", json!({}))["time"], json!(0.0));
}

#[test]
fn copy_and_paste_and_plans_with_revisions_work_for_guests() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Quelle");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    layer(&host_engine, "Abstand");
    settled(&host_engine, &[&anna]);
    must(&anna, "layer.select", json!({"layers":[shared]}));
    must(&anna, "edit.copy", json!({}));
    must(&anna, "edit.paste", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!(names(&anna).iter().filter(|name| name.starts_with("Quelle")).count(), 2);
    let text = must(&anna, "layer.newText", json!({"text":"Hallo Welt"}))["layer"].as_u64().unwrap();
    settled(&host_engine, &[&anna]);
    let comp = must(&anna, "project.summary", json!({}))["activeComp"].clone();
    let search = must(&anna, "text.searchContent", json!({"comps":[comp],"needle":"Hallo"}));
    let target = &search["targets"][0];
    let selected = json!([{"comp":target["comp"],"layer":target["layer"],"prop":target["prop"],"start":0,"end":5}]);
    let plan = must(&anna, "text.replacePlan", json!({"comps":[comp],"needle":"Hallo","selected":selected,"replacement":"Servus","expectedSearch":search}));
    must(
        &anna,
        "text.replaceMatches",
        json!({"comps":[comp],"needle":"Hallo","selected":selected,"replacement":"Servus","expectedPlan":plan,"confirmReplace":true}),
    );
    settled(&host_engine, &[&anna]);
    assert!(value(&host_engine, text, "text/sourceText").to_string().contains("Servus Welt"));
    layer(&host_engine, "Danach");
    settled(&host_engine, &[&anna]);
    assert!(
        run(
            &anna,
            "text.replaceMatches",
            json!({"comps":[comp],"needle":"Hallo","selected":selected,"replacement":"Moin","expectedPlan":plan,"confirmReplace":true})
        )
        .is_err()
    );
}

#[test]
fn watching_removing_and_leaving() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let ((anna, a), (ben, b)) = (join(&host, "A"), join(&host, "B"));
    let (watcher, _) = a.people();
    host.set_role(watcher, Role::Watch);
    eventually("Anna sieht nur zu", || !a.may_edit());
    assert_eq!(set(&anna, shared, "transform/opacity", json!(1)).unwrap_err(), "Du siehst in dieser Sitzung nur zu.");
    host.set_role(watcher, Role::Edit);
    eventually("Anna darf wieder", || a.may_edit());
    set(&anna, shared, "transform/opacity", json!(55)).unwrap();
    assert!(host.invitation().is_none());
    host.invite().unwrap();
    let old = invite(&host);
    host.remove(watcher);
    eventually("Anna ist raus", || a.phase() == Phase::Ended(End::Removed));
    assert!(host.invitation().is_none());
    assert!(crate::collab::guest::Guest::join(Engine::start().unwrap(), old, APP.into(), "A", nowhere(), silent()).is_err());
    eventually("Annas Kopie bleibt offen", || must(&anna, "project.summary", json!({}))["dirty"] == json!(true));
    set(&anna, shared, "transform/opacity", json!(77)).unwrap();
    assert_eq!((opacity(&anna, shared), opacity(&host_engine, shared)), (77.0, 55.0));
    assert_eq!(host.take_back(watcher, "A"), Ok(true));
    settled(&host_engine, &[&ben]);
    assert_eq!(opacity(&ben, shared), 100.0);
    b.leave();
    eventually("Ben ist gegangen", || host.people().iter().all(|person| person.name != "B"));
    assert_eq!(b.phase(), Phase::Ended(End::Left));
}

#[test]
fn a_guest_who_wrecks_everything_can_be_taken_back_completely() {
    let host_engine = studio();
    let layers: Vec<u64> = (0..40).map(|index| layer(&host_engine, &format!("Ebene {index}"))).collect();
    let host = host(&host_engine);
    let before = stand(&host_engine);
    let (anna, a) = join(&host, "A");
    for layer in &layers {
        set(&anna, *layer, "transform/opacity", json!(1)).unwrap();
    }
    must(&anna, "edit.clear", json!({"layers":layers}));
    let comp = must(&anna, "project.summary", json!({}))["activeComp"].clone();
    must(&anna, "project.delete", json!({"items":[comp]}));
    let id = a.people().0;
    a.leave();
    eventually("Anna ist gegangen", || host.people().iter().any(|person| person.left));
    assert_eq!(host.take_back(id, "A"), Ok(true));
    let restored = project(&host_engine);
    let kept = restored.comps().map(|(_, comp)| comp.layers.len()).sum::<usize>();
    assert_eq!(kept, 40);
    assert!(layers.iter().all(|layer| restored.comps().any(|(_, comp)| comp.layer(l8engine_engine::project::LayerId(*layer)).is_some())));
    must(&host_engine, "comp.open", json!({"comp":comp}));
    assert_eq!(opacity(&host_engine, layers[0]), 100.0);
    must(&host_engine, "edit.undo", json!({}));
    assert!(project(&host_engine).comps().next().is_none());
    must(&host_engine, "edit.redo", json!({}));
    assert_ne!(before, String::new());
}

#[test]
fn saving_keeps_going_and_switching_the_project_ends_the_session() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("Film.ecproj");
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    set(&anna, shared, "transform/opacity", json!(21)).unwrap();
    must(&host_engine, "file.saveAs", json!({"path":path}));
    set(&anna, shared, "transform/opacity", json!(22)).unwrap();
    assert_eq!(must(&host_engine, "project.summary", json!({}))["dirty"], json!(true));
    let saved = Engine::start().unwrap();
    must(&saved, "file.open", json!({"path":path}));
    assert_eq!(opacity(&saved, shared), 21.0);
    must(&host_engine, "file.newProject", json!({}));
    eventually("Sitzung beendet", || a.phase() == Phase::Ended(End::ProjectSwitched));
    assert_eq!(host.ended(), Some(End::ProjectSwitched));
    assert_eq!(opacity(&anna, shared), 22.0);
    set(&anna, shared, "transform/opacity", json!(23)).unwrap();
    must(&anna, "edit.undo", json!({}));
    assert_eq!(opacity(&anna, shared), 22.0);
}

#[test]
fn a_guest_who_opens_another_project_leaves_and_keeps_that_project() {
    let host_engine = studio();
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    must(&anna, "file.newProject", json!({}));
    eventually("Anna ist gegangen", || a.phase() == Phase::Ended(End::Moved));
    eventually("Gastgeber weiß es", || host.people().len() == 1);
    std::thread::sleep(std::time::Duration::from_millis(100));
    must(&anna, "comp.new", json!({"name":"Eigenes"}));
    assert_eq!(project(&anna).comps().count(), 1);
    assert_eq!(names(&host_engine), Vec::<String>::new());
}

#[test]
fn local_view_settings_of_a_guest_stay_its_own() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    let resolution = |engine: &Engine| project(engine).comps().next().unwrap().1.resolution;
    must(&anna, "view.res.half", json!({}));
    set(&host_engine, shared, "transform/opacity", json!(9)).unwrap();
    settled(&host_engine, &[&anna]);
    assert_ne!(resolution(&anna), resolution(&host_engine));
    set(&anna, shared, "transform/opacity", json!(8)).unwrap();
    assert_ne!(resolution(&anna), resolution(&host_engine));
    assert!(active(&a));
}

#[test]
fn a_guests_own_tools_cannot_change_the_project_past_the_host() {
    let host_engine = studio();
    layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    let args = json!({"command":"layer.newSolid","params":{"name":"KI"}});
    assert!(crate::agent_tools::call(&anna, "execute_command", &args, true, || {}).err().unwrap().contains("Gastgeber"));
    anna.with(|backend| backend.exec("layer.newSolid", json!({"name":"Heimlich"})).unwrap()).unwrap().recv().unwrap();
    settled(&host_engine, &[&anna]);
    assert_eq!(names(&anna), ["Ebene"]);
}

fn random_edit(engine: &Engine, chance: &mut Chance, author: &str) {
    let layers: Vec<u64> = {
        let project = project(engine);
        project.comps().flat_map(|(_, comp)| comp.layers.iter().map(|layer| layer.id.0).collect::<Vec<_>>()).collect()
    };
    let any = if layers.is_empty() { 0 } else { layers[chance.below(layers.len())] };
    let number = chance.below(100);
    let (command, params) = match chance.below(16) {
        0 | 1 => ("layer.newSolid", json!({"name":format!("{author} {number}")})),
        2 => ("layer.newText", json!({"text":format!("{author} {number}")})),
        3 => ("edit.clear", json!({"layers":[any]})),
        4 | 5 => ("prop.set", json!({"layer":any,"path":"transform/position","value":[number, number * 2]})),
        6 => ("prop.set", json!({"layer":any,"path":"transform/opacity","value":number})),
        7 => ("prop.addKey", json!({"layer":any,"path":"transform/rotation","time":number as f64 / 20.0,"value":number})),
        8 => ("layer.rename", json!({"layer":any,"name":format!("{author} {number}")})),
        9 => ("layer.arrange", json!({"layers":[any],"to":(["front","forward","backward","back"][number % 4])})),
        10 => ("effect.apply", json!({"layers":[any],"effect":BLUR_EFFECT})),
        11 => ("layer.setParent", json!({"layers":[any],"parent":layers.get(number % layers.len().max(1))})),
        12 => ("edit.duplicate", json!({"layers":[any]})),
        13 | 14 => ("edit.undo", json!({})),
        _ => ("edit.redo", json!({})),
    };
    let _ = run(engine, command, params);
}

#[test]
fn random_edits_from_four_sides_end_in_the_same_project() {
    for seed in 1..=4 {
        let host_engine = studio();
        for index in 0..6 {
            layer(&host_engine, &format!("Start {index}"));
        }
        let host = host(&host_engine);
        let guests: Vec<_> = ["B", "C", "D"].iter().map(|name| join(&host, name)).collect();
        std::thread::scope(|scope| {
            for (index, engine) in guests.iter().map(|(engine, _)| engine).chain([&host_engine]).enumerate() {
                scope.spawn(move || {
                    let mut chance = Chance::new(seed * 100 + index as u64);
                    for _ in 0..120 {
                        random_edit(engine, &mut chance, &format!("P{index}"));
                    }
                });
            }
        });
        settled(&host_engine, &guests.iter().map(|(engine, _)| engine).collect::<Vec<_>>());
        assert!(guests.iter().all(|(_, guest)| active(guest)));
        let text = project(&host_engine).to_file_json().unwrap();
        assert_eq!(l8engine_engine::project::Project::from_json(&text).unwrap(), *project(&host_engine));
        for (_, comp) in project(&host_engine).comps() {
            let present = |id: Option<l8engine_engine::project::LayerId>| id.is_none_or(|id| comp.layer(id).is_some());
            assert!(comp.layers.iter().all(|layer| present(layer.parent)), "Startwert {seed}");
        }
        must(&host_engine, "l8.frame", json!({"maxSide":64}));
        host.end(End::Stopped);
    }
}

#[test]
fn two_hundred_layers_stay_quick() {
    let host_engine = studio();
    let layers: Vec<u64> = (0..200).map(|index| layer(&host_engine, &format!("Ebene {index}"))).collect();
    let host = host(&host_engine);
    let start = Instant::now();
    let (anna, _a) = join(&host, "A");
    let joined = start.elapsed();
    let start = Instant::now();
    for step in 0..100 {
        set(&anna, layers[step % 200], "transform/opacity", json!(step)).unwrap();
    }
    let guest_edit = start.elapsed() / 100;
    let start = Instant::now();
    for step in 0..100 {
        set(&host_engine, layers[step % 200], "transform/rotation", json!(step)).unwrap();
    }
    let host_edit = start.elapsed() / 100;
    settled(&host_engine, &[&anna]);
    let alone = studio();
    let own: Vec<u64> = (0..200).map(|index| layer(&alone, &format!("Ebene {index}"))).collect();
    let start = Instant::now();
    for step in 0..100 {
        set(&alone, own[step % 200], "transform/rotation", json!(step)).unwrap();
    }
    println!("200 Ebenen: Beitritt {joined:?}, Gast-Befehl {guest_edit:?}, Gastgeber-Befehl {host_edit:?}, ohne Sitzung {:?}", start.elapsed() / 100);
    assert!(guest_edit.as_millis() < 250, "{guest_edit:?}");
}

fn tracked(engine: &Engine, id: u64) -> usize {
    let project = project(engine);
    let layer = project.comps().find_map(|(_, comp)| comp.layer(LayerId(id))).unwrap();
    let points = layer.trackers().flat_map(|(group, _)| group.track_points());
    points.filter_map(|point| point.get("featureCenter")).map(|center| center.keys.len()).sum()
}

#[test]
fn a_running_analysis_keeps_its_own_step_while_a_guest_edits() {
    super::room::share();
    let host_engine = Engine::start().unwrap();
    must(&host_engine, "comp.new", json!({"name":"Kurz","width":64,"height":36,"duration":2,"frameRate":30}));
    let id = layer(&host_engine, "Ebene");
    must(&host_engine, "track.new", json!({"layer":id}));
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    set(&host_engine, id, "transform/opacity", json!(50)).unwrap();
    must(&host_engine, "track.analyze", json!({"layer":id,"start":0}));
    set(&anna, id, "transform/rotation", json!(30)).unwrap();
    eventually("die Analyse ist fertig", || {
        let finished = host_engine.with(|backend| {
            let session = backend.session().unwrap();
            session.poll_track();
            session.held_jobs().is_empty()
        });
        finished.unwrap().recv().unwrap()
    });
    assert_eq!(tracked(&host_engine, id), 60);
    settled(&host_engine, &[&anna]);
    must(&host_engine, "edit.undo", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!((tracked(&anna, id), opacity(&anna, id), value(&anna, id, "transform/rotation")), (0, 50.0, json!(30.0)));
    must(&host_engine, "edit.redo", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!(tracked(&anna, id), 60);
}

#[test]
fn undoing_an_ai_answer_never_takes_a_guests_edit_with_it() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    let answer = UndoRun::labelled(ANSWER_LABEL);
    let agent = |path: &'static str, value: Value| {
        let answer = answer.clone();
        let done = host_engine.with(move |backend| {
            let params = json!({"layer":shared,"path":path,"value":value});
            answer.join(backend, |backend| backend.exec("prop.set", params).map(drop).map_err(|error| error.to_string()))
        });
        done.unwrap().recv().unwrap().unwrap();
    };
    let single = || {
        let answer = answer.clone();
        host_engine.with(move |backend| answer.only_step(backend.session().unwrap()).is_some()).unwrap().recv().unwrap()
    };
    agent("transform/opacity", json!(20));
    assert!(single());
    set(&anna, shared, "transform/rotation", json!(30)).unwrap();
    assert!(!single());
    agent("transform/position", json!([5, 5]));
    assert!(!single());
    settled(&host_engine, &[&anna]);
    must(&host_engine, "edit.undo", json!({}));
    must(&host_engine, "edit.undo", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!((opacity(&anna, shared), value(&anna, shared, "transform/rotation")), (100.0, json!(30.0)));
}

#[test]
fn guests_use_transitions_and_checked_plans() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    must(&anna, "transition.apply", json!({"layers":[shared],"edge":"start","kind":"wipe","duration":1}));
    must(&anna, "layer.fade", json!({"layers":[shared],"out":1}));
    settled(&host_engine, &[&anna]);
    let summary = must(&anna, "project.summary", json!({}));
    let property = project(&anna)
        .comps()
        .find_map(|(_, comp)| comp.layer(l8engine_engine::project::LayerId(shared))?.props.prop("transform/rotation").map(|property| property.uid));
    let target = json!({"comp":summary["activeComp"],"layer":shared,"prop":property});
    must(&anna, "layer.select", json!({"layers":[shared]}));
    let settings = json!({"startSeconds":1,"durationSeconds":2,"peakFraction":0.5,"delta":[30]});
    let plan = must(&anna, "anim.peakPlan", json!({"target":target,"settings":settings}));
    must(&anna, "anim.applyPeakPattern", json!({"target":target,"settings":settings,"expectedPlan":plan,"confirmPattern":true}));
    settled(&host_engine, &[&anna]);
    let keys = project(&host_engine)
        .comps()
        .next()
        .unwrap()
        .1
        .layer(l8engine_engine::project::LayerId(shared))
        .unwrap()
        .props
        .prop("transform/rotation")
        .unwrap()
        .keys
        .len();
    assert_eq!(keys, 3);
}

#[test]
fn the_hosts_render_queue_survives_a_guests_undo_and_a_take_back() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    set(&anna, shared, "transform/opacity", json!(10)).unwrap();
    set(&anna, shared, "transform/rotation", json!(10)).unwrap();
    must(&host_engine, "renderQueue.add", json!({}));
    must(&anna, "edit.undo", json!({}));
    settled(&host_engine, &[&anna]);
    assert_eq!((value(&anna, shared, "transform/rotation"), opacity(&anna, shared)), (json!(0.0), 10.0));
    assert_eq!(project(&host_engine).render_queue.len(), 1);
    assert_eq!(host.take_back(a.people().0, "A"), Ok(true));
    assert_eq!((opacity(&host_engine, shared), project(&host_engine).render_queue.len()), (100.0, 1));
}

#[test]
fn a_guest_adding_more_than_fits_is_told_and_stays_connected() {
    let host_engine = studio();
    let host = host(&host_engine);
    let (anna, a) = join(&host, "A");
    let error = run(&anna, "layer.newText", json!({"text":"x".repeat(2 << 20)})).unwrap_err();
    assert!(error.contains("zu groß"), "{error}");
    let made = layer(&anna, "Danach");
    settled(&host_engine, &[&anna]);
    assert!(made > 0 && active(&a));
}

#[test]
fn what_people_who_left_did_stays_known() {
    let host_engine = studio();
    let shared = layer(&host_engine, "Ebene");
    let host = host(&host_engine);
    for round in 0..11 {
        let (anna, a) = join(&host, &format!("G{round}"));
        set(&anna, shared, "transform/opacity", json!(round)).unwrap();
        a.leave();
        eventually("gegangen", || host.people().iter().all(|person| !person.connected || person.name == "Anna"));
    }
    assert_eq!(host.people().iter().filter(|person| person.left).count(), 11);
    assert_eq!(opacity(&host_engine, shared), 10.0);
}

#[test]
fn redo_brings_back_the_own_layer_even_after_others_added_some() {
    let host_engine = studio();
    let host = host(&host_engine);
    let ((anna, _a), (ben, _b)) = (join(&host, "A"), join(&host, "B"));
    must(&anna, "layer.newText", json!({"text":"Von Anna","name":"Anna"}));
    must(&anna, "edit.undo", json!({}));
    must(&ben, "layer.newText", json!({"text":"Von Ben","name":"Ben"}));
    layer(&host_engine, "Gastgeber");
    must(&anna, "edit.redo", json!({}));
    settled(&host_engine, &[&anna, &ben]);
    let mut found = names(&host_engine);
    found.sort();
    assert_eq!(found, ["Anna", "Ben", "Gastgeber"]);
}

#[test]
fn a_redone_precomposition_never_points_at_something_else() {
    let host_engine = studio();
    let (one, two) = (layer(&host_engine, "Eins"), layer(&host_engine, "Zwei"));
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    must(&anna, "layer.precompose", json!({"layers":[one, two],"name":"Zusammen"}));
    must(&anna, "edit.undo", json!({}));
    must(&host_engine, "comp.new", json!({"name":"Andere","width":100,"height":100}));
    must(&anna, "edit.redo", json!({}));
    settled(&host_engine, &[&anna]);
    let found = names(&host_engine);
    assert!(found.contains(&"Eins".to_string()) && found.contains(&"Zwei".to_string()), "{found:?}");
    let after = project(&host_engine);
    let mut comps: Vec<String> = after.comps().map(|(id, _)| after.items[id].name.clone()).collect();
    comps.sort();
    assert_eq!(comps, ["Andere", "Film", "Zusammen"]);
}

#[test]
fn nothing_left_to_undo_is_shown_as_such() {
    let host_engine = studio();
    let doomed = layer(&host_engine, "Weg");
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    set(&anna, doomed, "transform/opacity", json!(5)).unwrap();
    must(&host_engine, "edit.clear", json!({"layers":[doomed]}));
    settled(&host_engine, &[&anna]);
    let _ = run(&anna, "edit.undo", json!({}));
    eventually("nichts mehr rückgängig zu machen", || {
        must(&anna, "command.list", json!({})).as_array().unwrap().iter().any(|command| command["id"] == "edit.undo" && command["enabled"] == false)
    });
    assert!(names(&host_engine).is_empty());
}

#[test]
fn a_composition_waiting_for_export_survives_a_guests_undo() {
    let host_engine = studio();
    let host = host(&host_engine);
    let (anna, _a) = join(&host, "A");
    let made = must(&anna, "comp.new", json!({"name":"Vom Gast","width":100,"height":100}))["comp"].clone();
    must(&host_engine, "renderQueue.add", json!({"comp":made}));
    let undone = run(&anna, "edit.undo", json!({}));
    assert!(undone.is_err(), "{undone:?}");
    settled(&host_engine, &[&anna]);
    let after = project(&host_engine);
    assert!(after.render_queue.iter().all(|job| after.comp(job.comp).is_some()) && after.render_queue.len() == 1);
}
