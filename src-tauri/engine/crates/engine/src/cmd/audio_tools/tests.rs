use std::sync::Arc;

use l8engine_project::{Footage, FootageKind, ItemId, ItemKind};
use l8engine_time::Tick;
use serde_json::{Value, json};

use super::duck::envelope;
use super::loudness::Meter;
use crate::Session;
use crate::render::{FootageSource, Image};

type Signal = fn(f64) -> f32;

struct Source(Signal);

impl FootageSource for Source {
    fn frame(&self, _: ItemId, _: &Footage, _: Tick) -> Option<Arc<Image>> {
        None
    }

    fn audio(&self, _: ItemId, footage: &Footage, start: Tick, frames: usize, rate: u32) -> Option<Vec<f32>> {
        let signal: Signal = if footage.path == "music.wav" { |t| 0.4 * (t * 2764.6).sin() as f32 } else { self.0 };
        let first = start.to_units_floor(i64::from(rate));
        Some((0..frames).flat_map(|i| [signal((first + i as i64) as f64 / f64::from(rate)); 2]).collect())
    }
}

fn session(signal: Signal, seconds: f64) -> Session {
    let mut s = Session::new();
    s.footage = Arc::new(Source(signal));
    s.execute("comp.new", json!({"name": "Mix", "duration": seconds, "frameRate": 25})).unwrap();
    s
}

fn add(s: &mut Session, path: &str, seconds: f64) -> u64 {
    let audio = Footage { kind: FootageKind::Audio, has_audio: true, duration: Tick::from_seconds_f64(seconds), path: path.into(), ..Default::default() };
    let item = Arc::make_mut(&mut s.project).add_item(path, l8engine_color::Label::SeaFoam, None, ItemKind::Footage(audio));
    s.execute("layer.addItem", json!({"item": item.0, "time": 0})).unwrap();
    s.state.selected_layers[0].0
}

fn filmed(s: &mut Session, path: &str, seconds: f64) -> u64 {
    let duration = Tick::from_seconds_f64(seconds);
    let video =
        Footage { kind: FootageKind::Video, width: 64, height: 64, has_video: true, has_audio: true, duration, path: path.into(), ..Default::default() };
    let item = Arc::make_mut(&mut s.project).add_item(path, l8engine_color::Label::Aqua, None, ItemKind::Footage(video));
    s.execute("layer.addItem", json!({"item": item.0, "time": 0})).unwrap();
    s.state.selected_layers[0].0
}

fn picture(s: &mut Session, from: f64, to: f64) -> u64 {
    let id = s.execute("layer.newText", json!({"text": "Picture"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("layer.timing", json!({"layers": [id], "in": from, "out": to})).unwrap();
    id
}

fn ends_at(s: &Session, layer: u64) -> f64 {
    s.active_comp().unwrap().layers.iter().find(|other| other.id.0 == layer).unwrap().out_point.seconds()
}

fn run(s: &mut Session, command: &str, params: Value) -> Value {
    s.execute_checked(command, params).unwrap()
}

fn tone(meter: &mut Meter, db: f64, seconds: f64) {
    let gain = 10f64.powf(db / 20.0);
    let samples: Vec<f32> =
        (0..(seconds * 48_000.0) as usize).flat_map(|i| [(gain * (i as f64 * std::f64::consts::TAU * 1000.0 / 48_000.0).sin()) as f32; 2]).collect();
    meter.feed(&samples);
}

#[test]
fn loudness_matches_the_ebu_reference_signals() {
    let cases: [(&[(f64, f64)], f64); 5] = [
        (&[(-23.0, 20.0)], -23.0),
        (&[(-33.0, 20.0)], -33.0),
        (&[(-36.0, 10.0), (-23.0, 60.0), (-36.0, 10.0)], -23.0),
        (&[(-72.0, 10.0), (-36.0, 10.0), (-23.0, 60.0), (-36.0, 10.0), (-72.0, 10.0)], -23.0),
        (&[(-26.0, 20.0), (-20.0, 20.1), (-26.0, 20.0)], -23.0),
    ];
    for (parts, expected) in cases {
        let mut meter = Meter::new(48_000);
        for (db, seconds) in parts {
            tone(&mut meter, *db, *seconds);
        }
        let measured = meter.integrated().unwrap();
        assert!((measured - expected).abs() <= 0.1, "{parts:?}: {measured}");
    }
    let mut silent = Meter::new(48_000);
    silent.feed(&[0.0; 96_000]);
    assert!(silent.integrated().is_none());
}

fn talk(t: f64) -> f32 {
    let speaking = (1.0..3.0).contains(&t) || (5.0..7.0).contains(&t);
    if speaking { (0.3 * (t * 1256.6).sin()) as f32 } else { 0.0 }
}

#[test]
fn normalizing_reaches_the_target_and_undoes_in_one_step() {
    let mut s = session(|t| (0.05 * (t * 6283.2).sin()) as f32, 10.0);
    let layer = add(&mut s, "voice.wav", 10.0);
    let before = s.project.clone();
    let change = run(&mut s, "audio.normalize", json!({"layers": [layer], "target": -16}))["changes"][0].clone();
    assert_eq!(change["limitedByPeak"], false);
    let after = run(&mut s, "audio.loudness", json!({"layers": [layer]}))["integrated"].as_f64().unwrap();
    assert!((after + 16.0).abs() < 0.1, "{after}");
    let job = s.loudness_job(s.active_comp_id().unwrap());
    let elsewhere = std::thread::spawn(move || job().unwrap()).join().unwrap();
    assert_eq!(elsewhere, run(&mut s, "audio.loudness", json!({})));
    assert!(s.undo());
    assert!(s.project.same_content(&before));

    let limited = run(&mut s, "audio.normalize", json!({"target": 0, "peak": -6}));
    assert_eq!(limited["changes"][0]["limitedByPeak"], true);
    let peak = run(&mut s, "audio.loudness", json!({}))["peak"].as_f64().unwrap();
    assert!((peak + 6.0).abs() < 0.1, "{peak}");
    assert!(s.execute_checked("audio.normalize", json!({"target": 5})).is_err());
}

#[test]
fn measuring_needs_an_audible_clip() {
    let mut s = session(|_| 0.0, 5.0);
    assert!(s.execute_checked("audio.loudness", json!({})).is_err());
    let layer = add(&mut s, "voice.wav", 5.0);
    assert_eq!(run(&mut s, "audio.loudness", json!({"layers": [layer]}))["integrated"], Value::Null);
    assert!(s.execute_checked("audio.normalize", json!({"layers": [layer]})).is_err());
    assert!(s.execute_checked("clip.removeSilences", json!({"layer": layer})).is_err());
    assert!(s.execute_checked("audio.beats", json!({"layer": layer})).is_err());
}

fn level(s: &Session, layer: u64, seconds: f64) -> f64 {
    let comp = s.active_comp().unwrap();
    let layer = comp.layers.iter().find(|item| item.id.0 == layer).unwrap();
    let levels = layer.props.sub("audio").unwrap().get("levels").unwrap();
    levels.value_at(layer.layer_time(Tick::from_seconds_f64(seconds))).as_vec2()[0]
}

#[test]
fn ducking_lowers_the_music_only_while_someone_speaks_and_can_be_repeated() {
    let mut s = session(talk, 10.0);
    let voice = add(&mut s, "voice.wav", 10.0);
    let music = add(&mut s, "music.wav", 10.0);
    run(&mut s, "prop.set", json!({"layer": music, "path": "audio/levels", "value": [-3, -3]}));
    for amount in [-12.0, -20.0] {
        let result = run(&mut s, "audio.duck", json!({"music": [music], "amount": amount, "attack": 0.2, "release": 0.4}));
        assert_eq!(result["passages"], 2);
        for (at, expected) in [(0.5, -3.0), (2.0, -3.0 + amount), (4.0, -3.0), (6.0, -3.0 + amount), (9.0, -3.0)] {
            assert!((level(&s, music, at) - expected).abs() < 0.05, "{at}: {}", level(&s, music, at));
        }
    }
    assert_eq!(level(&s, voice, 2.0), 0.0);
    assert!(s.execute_checked("audio.duck", json!({"music": [music], "speech": [music]})).is_err());
    assert!(s.execute_checked("audio.duck", json!({"music": [music], "amount": 6})).is_err());
}

#[test]
fn duck_envelopes_join_close_passages_and_stay_inside_the_clip() {
    let points = envelope(&[(1.0, 2.0), (2.5, 3.0)], (0.9, 10.0), 0.25, 0.5);
    assert_eq!(points, vec![(0.9, false), (1.0, true), (3.0, true), (3.5, false)]);
    assert!(envelope(&[(1.0, 2.0)], (5.0, 6.0), 0.2, 0.2).is_empty());
}

#[test]
fn pauses_are_found_and_cut_out_with_the_clips_around_them() {
    let mut s = session(talk, 12.0);
    let voice = add(&mut s, "voice.wav", 8.0);
    let title = s.execute("layer.newText", json!({"text": "Title"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("layer.timing", json!({"layers": [title], "in": 8, "out": 9})).unwrap();
    let before = s.project.clone();
    let found = run(&mut s, "audio.silences", json!({"layer": voice, "padding": 0.0}));
    assert_eq!(found["pauses"].as_array().unwrap().len(), 3);
    assert!((found["seconds"].as_f64().unwrap() - 4.0).abs() < 0.2, "{found}");
    let result = run(&mut s, "clip.removeSilences", json!({"layer": voice, "padding": 0.0}));
    assert_eq!(result["removed"], 3);
    let comp = s.active_comp().unwrap();
    let mut spans: Vec<(f64, f64)> =
        comp.layers.iter().filter(|layer| layer.id.0 != title).map(|layer| (layer.in_point.seconds(), layer.out_point.seconds())).collect();
    spans.sort_by(|a, b| a.0.total_cmp(&b.0));
    assert_eq!(spans.len(), 2);
    assert!(spans[0].0 < 0.01 && (spans[0].1 - 2.0).abs() < 0.1 && (spans[1].0 - spans[0].1).abs() < 1e-9, "{spans:?}");
    let [track] = &comp.timeline_tracks[..] else { panic!("{:?}", comp.timeline_tracks) };
    assert!(track.kind == l8engine_project::TimelineTrackKind::Audio && track.layers.len() == 2, "{track:?}");
    let title_at = comp.layers.iter().find(|layer| layer.id.0 == title).unwrap().in_point.seconds();
    assert!((title_at - 4.0).abs() < 0.2, "{title_at}");
    assert!(s.undo());
    assert!(s.project.same_content(&before));
}

#[test]
fn pauses_at_the_end_leave_no_single_frame() {
    let mut s = session(talk, 20.0);
    s.execute_checked("comp.settings", json!({"frameRate": 60})).unwrap();
    let voice = add(&mut s, "voice.wav", 601.0 / 60.0);
    run(&mut s, "clip.removeSilences", json!({"layer": voice, "padding": 0.0}));
    let comp = s.active_comp().unwrap();
    assert!(comp.layers.iter().all(|layer| (layer.out_point - layer.in_point).seconds() > 1.0));
}

#[test]
fn whole_mix_loudness_leaves_locked_clips_alone() {
    let mut s = session(talk, 10.0);
    let layer = add(&mut s, "voice.wav", 10.0);
    s.execute("layer.setSwitch", json!({"layers": [layer], "switch": "lock", "value": true})).unwrap();
    assert!(s.execute_checked("audio.normalize", json!({})).is_err());
    assert_eq!(level(&s, layer, 2.0), 0.0);
}

fn click(t: f64) -> f32 {
    let beat = 60.0 / 128.0;
    let since = (t - 0.2).rem_euclid(beat);
    let hiss = ((t * 48_000.0).floor() * 12.9898).sin() * 0.01;
    if t >= 0.2 && since < 0.03 { (0.8 * (since * 1000.0).sin() * (-since * 80.0).exp() + hiss) as f32 } else { hiss as f32 }
}

#[test]
fn beats_match_a_click_track_and_become_markers_once() {
    let mut s = session(click, 20.0);
    let layer = add(&mut s, "voice.wav", 20.0);
    let found = run(&mut s, "audio.beats", json!({"layer": layer}));
    assert!((found["bpm"].as_f64().unwrap() - 128.0).abs() < 0.5, "{}", found["bpm"]);
    let beats: Vec<f64> = found["beats"].as_array().unwrap().iter().map(|beat| beat.as_f64().unwrap()).collect();
    for beat in &beats {
        let off = (beat - 0.2).rem_euclid(60.0 / 128.0);
        assert!(off.min(60.0 / 128.0 - off) < 0.03, "{beat}");
    }
    let all = run(&mut s, "audio.markBeats", json!({"layer": layer}))["markers"].as_u64().unwrap();
    let bars = run(&mut s, "audio.markBeats", json!({"layer": layer, "every": 4}))["markers"].as_u64().unwrap();
    assert_eq!(bars, all.div_ceil(4));
    assert_eq!(run(&mut s, "markers.list", json!({})).as_array().unwrap().len() as u64, bars);
}

#[test]
fn waveforms_come_in_slices_of_the_media() {
    let mut s = session(talk, 10.0);
    add(&mut s, "voice.wav", 10.0);
    let item = s.project.items.iter().find(|(_, item)| item.name == "voice.wav").map(|(id, _)| id.0).unwrap();
    let slice = run(&mut s, "audio.peaks", json!({"item": item, "from": 0, "to": 4, "rate": 50}));
    let values: Vec<i64> = slice["peaks"].as_array().unwrap().iter().map(|value| value.as_i64().unwrap()).collect();
    assert_eq!(values.len(), 400);
    assert!(values[..80].iter().all(|value| *value == 0));
    assert!(values[101] > 30 && values[100] < -30);
    assert_eq!(run(&mut s, "audio.peaks", json!({"item": item, "from": 9.5, "to": 99}))["peaks"].as_array().unwrap().len(), 50);
    assert!(s.execute_checked("audio.peaks", json!({"item": 9999})).is_err());
}

#[test]
fn beat_markers_stay_with_the_music_and_move_only_with_it() {
    for (music_start, expected) in [(0.0, 8.0), (6.0, 6.0)] {
        let mut s = session(click, 20.0);
        let music = add(&mut s, "voice.wav", 20.0);
        s.execute_checked("layer.timing", json!({"layers": [music], "start": music_start})).unwrap();
        let text = |s: &mut Session, start: f64, end: f64| {
            let id = s.execute_checked("layer.newText", json!({"text": "Clip"})).unwrap()["layer"].as_u64().unwrap();
            s.execute_checked("layer.timing", json!({"layers": [id], "in": start, "out": end})).unwrap();
            id
        };
        text(&mut s, 0.0, 20.0);
        let cut = text(&mut s, 2.0, 4.0);
        let comp = s.state.active_comp.unwrap();
        let marker =
            l8engine_project::Marker { time: Tick::from_seconds_f64(8.0), comment: "Takt".into(), label: l8engine_color::Label::Aqua, ..Default::default() };
        Arc::make_mut(&mut s.project).comp_mut(comp).unwrap().markers.push(marker);
        s.execute_checked("clip.rippleDelete", json!({"layers": [cut]})).unwrap();
        assert_eq!(s.execute_checked("markers.list", json!({})).unwrap()[0]["time"], json!(expected), "music from {music_start}");
    }
}

#[test]
fn removing_pauses_leaves_no_black_end_under_longer_music() {
    let mut s = session(talk, 9.0);
    let voice = add(&mut s, "voice.wav", 8.0);
    add(&mut s, "music.wav", 60.0);
    let title = s.execute("layer.newText", json!({"text": "Title"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("layer.timing", json!({"layers": [title], "in": 8, "out": 9})).unwrap();
    let before = s.project.clone();
    run(&mut s, "clip.removeSilences", json!({"layer": voice, "padding": 0.0}));
    let comp = s.active_comp().unwrap();
    let title = comp.layers.iter().find(|layer| layer.id.0 == title).unwrap();
    assert!((comp.duration.seconds() - 5.0).abs() < 0.2, "{:?}", comp.duration);
    assert_eq!(comp.duration, comp.frame_rate.snap_nearest(title.out_point));
    assert!(s.undo());
    assert!(s.project.same_content(&before));
}

#[test]
fn a_voice_that_ends_inside_the_composition_is_never_cut_off() {
    let mut s = session(talk, 10.0);
    add(&mut s, "voice.wav", 10.0);
    let clip = s.execute("layer.newText", json!({"text": "Clip"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("layer.timing", json!({"layers": [clip], "in": 6, "out": 10})).unwrap();
    s.execute_checked("clip.rippleDelete", json!({"layers": [clip]})).unwrap();
    assert_eq!(s.active_comp().unwrap().duration.seconds(), 10.0);
}

#[test]
fn removing_pauses_shortens_trimmed_music_that_ends_with_the_video_or_before() {
    for end in [9.0, 8.4] {
        let mut s = session(talk, 9.0);
        let voice = filmed(&mut s, "voice.wav", 8.0);
        let music = add(&mut s, "music.wav", 60.0);
        s.execute_checked("layer.timing", json!({"layers": [music], "out": end})).unwrap();
        picture(&mut s, 8.0, 9.0);
        let before = s.project.clone();
        run(&mut s, "clip.removeSilences", json!({"layer": voice, "padding": 0.0}));
        assert!((s.active_comp().unwrap().duration.seconds() - 5.0).abs() < 0.2, "{end}");
        assert_eq!(ends_at(&s, music), s.active_comp().unwrap().duration.seconds());
        assert!(s.undo());
        assert!(s.project.same_content(&before));
    }
}

#[test]
fn a_recording_that_ends_before_the_video_keeps_every_word() {
    let mut s = session(talk, 10.0);
    picture(&mut s, 0.0, 2.0);
    let first = add(&mut s, "voice.wav", 10.0);
    s.execute_checked("time.set", json!({"time": 6})).unwrap();
    run(&mut s, "edit.splitLayer", json!({"layers": [first]}));
    let second = s.active_comp().unwrap().layers.iter().find(|layer| layer.in_point.seconds() == 6.0).unwrap().id.0;
    run(&mut s, "clip.rippleDelete", json!({"layers": [second]}));
    assert_eq!((ends_at(&s, first), s.active_comp().unwrap().duration.seconds()), (6.0, 6.0));

    let mut s = session(talk, 10.0);
    picture(&mut s, 0.0, 2.0);
    let last = picture(&mut s, 2.0, 10.0);
    let voice = add(&mut s, "voice.wav", 8.0);
    s.execute_checked("layer.timing", json!({"layers": [voice], "out": 6})).unwrap();
    let music = add(&mut s, "music.wav", 60.0);
    s.execute_checked("layer.timing", json!({"layers": [music], "out": 10})).unwrap();
    run(&mut s, "clip.rippleDelete", json!({"layers": [last]}));
    assert_eq!((ends_at(&s, voice), s.active_comp().unwrap().duration.seconds()), (6.0, 6.0));

    let mut s = session(talk, 10.0);
    picture(&mut s, 0.0, 2.0);
    let voice = add(&mut s, "voice.wav", 8.0);
    s.execute_checked("layer.timing", json!({"layers": [voice], "out": 6})).unwrap();
    let effect = filmed(&mut s, "voice.wav", 1.0);
    s.execute_checked("layer.timing", json!({"layers": [effect], "start": 9})).unwrap();
    run(&mut s, "clip.rippleDelete", json!({"layers": [effect]}));
    assert_eq!(ends_at(&s, voice), 6.0);
}

#[test]
fn karaoke_stays_on_the_words_when_pauses_are_removed() {
    let mut s = session(talk, 8.0);
    s.expr = Some(Arc::new(l8engine_expr::Expressions));
    let voice = add(&mut s, "voice.wav", 8.0);
    let cues = [json!({"text": "Hallo du", "start": 1, "end": 3}), json!({"text": "Bis bald", "start": 5, "end": 7})];
    let made = run(&mut s, "addon.create", json!({"id": "karaoke", "values": {"cues": cues}}));
    run(&mut s, "clip.removeSilences", json!({"layer": voice, "padding": 0.0}));
    let comp = s.project.comp(ItemId(made["comp"].as_u64().unwrap())).unwrap();
    let cues = comp.addon.as_ref().unwrap().values["cues"].as_array().unwrap();
    for (cue, (start, end)) in cues.iter().zip([(0.0, 2.0), (2.0, 4.0)]) {
        assert!((cue["start"].as_f64().unwrap() - start).abs() < 0.15 && (cue["end"].as_f64().unwrap() - end).abs() < 0.15, "{cue}");
    }
    assert!((s.active_comp().unwrap().duration.seconds() - 4.0).abs() < 0.2);
}

#[test]
fn a_recording_that_accompanies_silent_pictures_is_never_cut_and_keeps_its_karaoke() {
    let mut s = session(talk, 12.0);
    s.expr = Some(Arc::new(l8engine_expr::Expressions));
    let voice = add(&mut s, "voice.wav", 12.5);
    s.execute_checked("layer.timing", json!({"layers": [voice], "out": 12})).unwrap();
    let mut picture = |from: i32, to: i32| {
        let id = s.execute("layer.newText", json!({"text": "Picture"})).unwrap()["layer"].as_u64().unwrap();
        s.execute("layer.timing", json!({"layers": [id], "in": from, "out": to})).unwrap();
        id
    };
    picture(0, 3);
    picture(6, 12);
    let title = run(&mut s, "comp.new", json!({"name": "Title", "duration": 3, "frameRate": 25, "open": false}))["comp"].clone();
    run(&mut s, "layer.addItem", json!({"item": title, "time": 3}));
    let middle = s.state.selected_layers[0].0;
    let cues = json!([{"text": "Hallo du", "start": 4, "end": 5}, {"text": "Bis bald", "start": 7, "end": 9}]);
    let made = run(&mut s, "addon.create", json!({"id": "karaoke", "values": {"cues": cues}}));
    run(&mut s, "clip.rippleDelete", json!({"layers": [middle]}));
    let kept = &s.project.comp(ItemId(made["comp"].as_u64().unwrap())).unwrap().addon.as_ref().unwrap().values["cues"];
    assert_eq!((kept[0]["start"].as_f64(), kept[1]["end"].as_f64()), (Some(4.0), Some(9.0)));
    let comp = s.active_comp().unwrap();
    assert_eq!(comp.duration.seconds(), 12.0);
    assert_eq!(comp.layers.iter().find(|layer| layer.id.0 == voice).unwrap().out_point.seconds(), 12.0);
}

#[test]
fn music_as_long_as_the_video_follows_when_the_last_clip_with_sound_goes() {
    let mut s = session(talk, 10.0);
    picture(&mut s, 0.0, 6.0);
    let last = filmed(&mut s, "voice.wav", 4.0);
    s.execute_checked("layer.timing", json!({"layers": [last], "start": 6})).unwrap();
    let music = add(&mut s, "music.wav", 60.0);
    s.execute_checked("layer.timing", json!({"layers": [music], "out": 10})).unwrap();
    run(&mut s, "clip.rippleDelete", json!({"layers": [last]}));
    assert_eq!((ends_at(&s, music), s.active_comp().unwrap().duration.seconds()), (6.0, 6.0));
}
