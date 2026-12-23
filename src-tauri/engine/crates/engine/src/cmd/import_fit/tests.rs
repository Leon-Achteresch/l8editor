use std::sync::Arc;

use l8engine_project::{Footage, FootageKind, ItemId, ItemKind};
use l8engine_time::{FrameRate, Tick};
use serde_json::{Value, json};

use super::{after, before, playback_rate, wanted};
use crate::Session;

fn fresh() -> (Session, ItemId) {
    let mut s = Session::default();
    s.execute("file.newProject", json!({})).unwrap();
    s.execute("comp.new", json!({"name": "Main", "width": 1920, "height": 1080, "frameRate": 30, "duration": 5})).unwrap();
    let comp = s.active_comp_id().unwrap();
    (s, comp)
}

fn footage(kind: FootageKind, seconds: f64) -> Footage {
    let picture = kind != FootageKind::Audio;
    let (width, height) = if picture { (1080, 1920) } else { (0, 0) };
    Footage { kind, width, height, frame_rate: FrameRate::FPS_60, duration: Tick::from_seconds_f64(seconds), has_video: picture, has_audio: true, ..Footage::default() }
}

fn import(s: &mut Session, comp: ItemId, mode: &str, files: &[(FootageKind, f64)]) -> bool {
    let fit = wanted(s, Some(comp), &json!({"fitEmptyComp": mode}));
    crate::cmd::app_more::grouped(s, "Import", |s| {
        let items = s.edit("Import", None, |project, _| {
            Ok(files.iter().map(|(kind, seconds)| project.add_item("Clip", l8engine_color::Label::Aqua, None, ItemKind::Footage(footage(*kind, *seconds))).0).collect::<Vec<_>>())
        })?;
        let fit = match fit {
            Some(fit) if before(s, fit, &items)? => Some(fit),
            _ => None,
        };
        for item in &items {
            s.execute("layer.addItem", json!({"comp": comp.0, "item": item}))?;
        }
        if let Some(fit) = fit {
            after(s, fit, &items)?;
        }
        Ok(fit.is_some())
    })
    .unwrap()
}

fn info(s: &mut Session) -> Value {
    s.execute("comp.info", json!({})).unwrap()
}

#[test]
fn the_first_import_takes_the_format_and_puts_clips_one_after_another() {
    let (mut s, comp) = fresh();
    let untouched = s.project.clone();
    assert!(import(&mut s, comp, "all", &[(FootageKind::Video, 12.0), (FootageKind::Audio, 60.0), (FootageKind::Video, 9.0)]));
    let now = s.project.comp(comp).unwrap();
    assert_eq!((now.width, now.height, now.frame_rate, now.duration.seconds()), (1080, 1920, FrameRate::FPS_60, 21.0));
    assert_eq!(now.work_area.1, now.duration);
    let mut spans: Vec<_> = now.layers.iter().map(|layer| (layer.in_point.seconds(), layer.out_point.seconds())).collect();
    spans.sort_by(|a, b| a.partial_cmp(b).unwrap());
    assert_eq!(spans, [(0.0, 12.0), (0.0, 60.0), (12.0, 21.0)]);
    let picture = now.layers.iter().find(|layer| layer.in_point > Tick::ZERO).unwrap();
    assert_eq!(picture.start_time.seconds(), 12.0);
    assert_eq!(info(&mut s)["timelineTracks"][0]["layers"].as_array().unwrap().len(), 2);
    let tracks = info(&mut s)["timelineTracks"].clone();
    s.execute("comp.setTimelineTracks", json!({"tracks": tracks})).unwrap();
    assert!(s.undo());
    assert!(s.undo());
    assert!(s.project.same_content(&untouched), "one undo takes the whole import back");
}

#[test]
fn a_chosen_default_format_stays_but_the_length_follows() {
    let (mut s, comp) = fresh();
    assert!(import(&mut s, comp, "timing", &[(FootageKind::Video, 12.0)]));
    let now = s.project.comp(comp).unwrap();
    assert_eq!((now.width, now.height, now.duration.seconds()), (1920, 1080, 12.0));
}

#[test]
fn anything_the_user_already_did_keeps_the_composition() {
    let edits: [(&str, Value); 3] =
        [("comp.settings", json!({"duration": 8})), ("layer.newText", json!({"text": "Titel"})), ("comp.new", json!({"name": "Zweite", "open": false}))];
    for (command, params) in edits {
        let (mut s, comp) = fresh();
        s.execute(command, params).unwrap();
        let before = info(&mut s);
        assert!(!import(&mut s, comp, "all", &[(FootageKind::Video, 12.0)]), "{command}");
        let after = info(&mut s);
        for key in ["width", "height", "duration", "frameRate"] {
            assert_eq!(after[key], before[key], "{command}: {key}");
        }
    }
}

#[test]
fn a_logo_or_music_alone_changes_nothing() {
    for kind in [FootageKind::Still, FootageKind::Audio] {
        let (mut s, comp) = fresh();
        assert!(!import(&mut s, comp, "all", &[(kind, 3.0)]));
        assert_eq!(s.project.comp(comp).unwrap().width, 1920);
    }
}

#[test]
fn phone_rates_become_rates_every_player_knows() {
    for (measured, expected) in [(22.86, 23.976), (29.97, 29.97), (29.99, 30.0), (28.4, 29.97), (59.8, 59.94), (240.0, 60.0), (12.0, 23.976)] {
        let rate = playback_rate(FrameRate::from_f64(measured)).as_f64();
        assert!((rate - expected).abs() < 0.01, "{measured}: {rate}");
    }
}
