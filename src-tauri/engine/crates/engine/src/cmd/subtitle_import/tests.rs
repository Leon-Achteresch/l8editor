use super::*;
use l8engine_keyframe::Value as KV;
use l8engine_project::Project;

pub(super) const SRT: &str = "1\n00:00:00,010 --> 00:00:01,010\nHallo 🌿\nZweite Zeile\n\n2\n00:00:01,040 --> 00:00:02,000\n$1.layer";

pub(super) fn setup() -> (Session, u64) {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"width":320,"height":180,"duration":3,"frameRate":25})).unwrap();
    s.execute_checked("layer.newText", json!({"text":"Existing text","style":"Bold"})).unwrap();
    s.execute_checked("layer.applyTextPreset", json!({"preset":"fadeUpCharacters"})).unwrap();
    s.execute_checked("prop.addKey", json!({"path":"transform/opacity","time":1,"value":50})).unwrap();
    let comp = s.state.active_comp.unwrap().0;
    (s, comp)
}
fn inspect(s: &mut Session, comp: u64, text: &str) -> Value {
    s.execute_checked("text.srtPreview", json!({"comp":comp,"text":text})).unwrap()
}
fn request(s: &mut Session, comp: u64, text: &str) -> Value {
    let plan = inspect(s, comp, text);
    json!({"comp":comp,"text":text,"expectedPreview":plan,"confirmImport":true})
}

#[test]
fn preview_is_read_only_and_matches_the_shared_frontend_contract() {
    let (mut s, comp) = setup();
    let (before, revision, history) = (s.project.to_json(), s.revision, s.history.undo.len());
    let plan = inspect(&mut s, comp, SRT);
    assert_eq!(plan["cues"][0]["start"], 0.0);
    assert_eq!(plan["cues"][0]["end"], 1.0);
    assert_eq!(plan["cues"][1]["text"], "$1.layer");
    let fixture: Value =
        serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../../src/editor/composition/subtitles/test/srt-preview.json"))).unwrap();
    let mut expected = fixture;
    expected["comp"] = json!(comp);
    expected["revision"] = json!(revision);
    expected["selectedLayers"] = json!(s.state.selected_layers.iter().map(|id| id.0).collect::<Vec<_>>());
    assert_eq!(plan, expected);
    assert_eq!((s.project.to_json(), s.revision, s.history.undo.len()), (before, revision, history));
    assert_eq!(inspect(&mut s, comp, &format!("\u{feff}{}", SRT.replace('\n', "\r\n"))), plan);
}

#[test]
fn rejects_all_invalid_intervals_and_incomplete_inputs_before_any_edit() {
    let (mut s, comp) = setup();
    let before = s.project.to_json();
    for text in [
        "",
        "\u{feff}",
        "1\n00:00:00,000 --> 00:00:01,000",
        "0\n00:00:00,000 --> 00:00:01,000\nX",
        "1\n00:00:00.000 --> 00:00:01,000\nX",
        "1\n00:00:60,000 --> 00:01:01,000\nX",
        "1\n00:00:01,000 --> 00:00:01,000\nX",
        "1\n00:00:01,000 --> 00:00:00,000\nX",
        "1\n00:00:00,001 --> 00:00:00,002\nX",
        "1\n00:00:02,000 --> 00:00:03,001\nX",
        "1\n00:00:00,000 --> 00:00:02,000\nX\n\n2\n00:00:01,000 --> 00:00:02,000\nY",
        "1\n00:00:00,000 --> 00:00:01,000\nX\n\n1\n00:00:01,000 --> 00:00:02,000\nY",
        "1\n00:00:00,000 --> 00:00:01,000 align:start\nX",
        "1\n00:00:00,000 --> 00:00:01,000\nX\0",
    ] {
        assert!(s.execute_checked("text.srtPreview", json!({"comp":comp,"text":text})).is_err(), "{text:?}");
        assert_eq!(s.project.to_json(), before);
    }
    let too_long = format!("1\n00:00:00,000 --> 00:00:01,000\n{}", "x".repeat(4001));
    assert!(s.execute_checked("text.srtPreview", json!({"comp":comp,"text":too_long})).is_err());
    assert!(s.execute_checked("text.srtPreview", json!({"comp":comp,"text":"x".repeat(MAX_BYTES+1)})).is_err());
    let too_many = (1..=201).map(|n| format!("{n}\n00:00:00,000 --> 00:00:00,040\nX")).collect::<Vec<_>>().join("\n\n");
    assert!(s.execute_checked("text.srtPreview", json!({"comp":comp,"text":too_many})).is_err());
}

#[test]
fn imports_literal_multiline_documents_with_exact_timing_one_undo_and_serialization() {
    let (mut s, comp) = setup();
    let old_layer = s.active_comp().unwrap().layers.iter().next().unwrap().clone();
    let (before, history, time) = (s.project.to_json(), s.history.undo.len(), s.time());
    let params = request(&mut s, comp, SRT);
    assert_eq!(s.execute_checked("text.importSrt", params).unwrap()["imported"], 2);
    assert_eq!(s.history.undo.len(), history + 1);
    let target = s.active_comp().unwrap();
    assert_eq!(target.layer(old_layer.id).unwrap(), &old_layer);
    for (name, text, start, end) in [("Untertitel 1", "Hallo 🌿\nZweite Zeile", 0.0, 1.0), ("Untertitel 2", "$1.layer", 1.04, 2.0)] {
        let layer = target.layers.iter().find(|layer| layer.name == name).unwrap();
        assert_eq!((layer.start_time.seconds(), layer.in_point.seconds(), layer.out_point.seconds()), (start, start, end));
        let prop = layer.props.prop("text/sourceText").unwrap();
        let KV::Text(doc) = &prop.value else { panic!("Structured editable text required") };
        assert_eq!(doc.text, text);
        assert!(prop.keys.is_empty() && prop.expr.is_none());
    }
    assert_eq!(s.time(), time);
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.execute_checked("edit.undo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), before);
    s.execute_checked("edit.redo", json!({})).unwrap();
    assert_eq!(s.project.to_json(), after);
}

#[test]
fn blocks_stale_modified_unconfirmed_and_switched_targets() {
    let (mut s, comp) = setup();
    let original = request(&mut s, comp, SRT);
    s.execute_checked("layer.select", json!({"layers":[]})).unwrap();
    assert!(s.execute_checked("text.importSrt", original.clone()).is_err());
    let original = request(&mut s, comp, SRT);
    for key in ["confirmImport", "text", "expectedPreview"] {
        let mut altered = original.clone();
        altered[key] = match key {
            "confirmImport" => json!(false),
            "text" => json!(SRT.replace("Hallo", "Changed")),
            _ => json!({}),
        };
        assert!(s.execute_checked("text.importSrt", altered).is_err());
    }
    s.execute_checked("layer.newNull", json!({})).unwrap();
    let before = s.project.to_json();
    assert!(s.execute_checked("text.importSrt", original).is_err());
    assert_eq!(s.project.to_json(), before);
    let stale = request(&mut s, comp, SRT);
    s.execute_checked("comp.new", json!({})).unwrap();
    let before = s.project.to_json();
    assert!(s.execute_checked("text.importSrt", stale.clone()).is_err());
    assert_eq!(s.project.to_json(), before);
    s.execute_checked("file.newProject", json!({})).unwrap();
    assert!(s.execute_checked("text.importSrt", stale).is_err());
}

#[test]
fn fractional_frame_rate_uses_composition_zero_independent_of_cti_and_display_start() {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"width":1920,"height":1080,"duration":5,"frameRate":30000.0/1001.0,"startTime":3600})).unwrap();
    s.execute_checked("time.set", json!({"time":2})).unwrap();
    let (comp, time) = (s.state.active_comp.unwrap().0, s.time());
    let request = request(&mut s, comp, SRT);
    let cues = request["expectedPreview"]["cues"].as_array().unwrap().clone();
    s.execute_checked("text.importSrt", request).unwrap();
    for cue in cues {
        let name = format!("Untertitel {}", cue["number"]);
        let layer = s.active_comp().unwrap().layers.iter().find(|layer| layer.name == name).unwrap();
        assert_eq!(json!(layer.in_point.seconds()), cue["start"]);
        assert_eq!(json!(layer.out_point.seconds()), cue["end"]);
    }
    assert_eq!(s.time(), time);
}

#[test]
fn tiny_compositions_preview_the_actual_minimum_text_box_and_position() {
    for size in [1, 4] {
        let mut s = Session::default();
        // comp.new enforces 4px, while the project reader accepts legacy 1px sizes.
        s.execute_checked("comp.new", json!({"width":4,"height":4,"duration":3,"frameRate":25})).unwrap();
        let comp = s.state.active_comp.unwrap().0;
        if size == 1 {
            let target = std::sync::Arc::make_mut(&mut s.project).comp_mut(ItemId(comp)).unwrap();
            target.width = 1;
            target.height = 1;
            s.project = std::sync::Arc::new(Project::from_json(&s.project.to_json()).unwrap());
            assert_eq!(s.active_comp().unwrap().width, 1);
        }
        let params = request(&mut s, comp, SRT);
        let bx = params["expectedPreview"]["box"].as_array().unwrap().iter().map(|n| n.as_f64().unwrap()).collect::<Vec<_>>();
        assert!(bx[2] >= 1.0 && bx[3] >= 1.0);
        assert!(bx[0] >= 0.0 && bx[1] >= 0.0 && bx[0] + bx[2] <= f64::from(size) && bx[1] + bx[3] <= f64::from(size));
        if size == 1 {
            assert_eq!(bx, vec![0.0, 0.0, 1.0, 1.0]);
        }
        assert_eq!(params["expectedPreview"]["fontSize"], 1.0);
        s.execute_checked("text.importSrt", params).unwrap();
        for layer in s.active_comp().unwrap().layers.iter() {
            let KV::Text(doc) = &layer.props.prop("text/sourceText").unwrap().value else { panic!("text document") };
            assert_eq!(doc.box_size, Some([bx[2], bx[3]]));
            assert_eq!(doc.size, 1.0);
            assert_eq!(layer.props.prop("transform/position").unwrap().value, KV::Vec3([bx[0] + bx[2] / 2.0, bx[1] + bx[3] / 2.0, 0.0]));
        }
    }
}

#[test]
fn cue_limit_is_checked_on_otherwise_valid_intervals_and_active_text_editing_blocks_import() {
    let mut s = Session::default();
    s.execute_checked("comp.new", json!({"duration":20,"frameRate":25})).unwrap();
    let comp = s.state.active_comp.unwrap().0;
    let stamp = |millis: usize| format!("00:00:{:02},{:03}", millis / 1000, millis % 1000);
    let cues: Vec<_> = (0..201).map(|index| format!("{}\n{} --> {}\nX", index + 1, stamp(index * 40), stamp((index + 1) * 40))).collect();
    let valid = cues[..200].join("\n\n");
    assert_eq!(inspect(&mut s, comp, &valid)["cues"].as_array().unwrap().len(), 200);
    assert!(s.execute_checked("text.srtPreview", json!({"comp":comp,"text":cues.join("\n\n")})).is_err());
    let params = request(&mut s, comp, &valid);
    s.execute_checked("layer.newText", json!({"text":"Editing","edit":true})).unwrap();
    let before = s.project.to_json();
    assert!(s.execute_checked("text.importSrt", params).is_err());
    assert_eq!(s.project.to_json(), before);
}

#[test]
fn failed_import_batch_rolls_back_and_literal_steps_preserve_default_references() {
    let (mut s, comp) = setup();
    let plan = inspect(&mut s, comp, SRT);
    let mut commands = steps(comp, &plan);
    commands.push(json!({"command":"missing.command"}));
    let (before, history) = (s.project.to_json(), s.history.undo.len());
    assert!(s.execute_checked("engine.batch", json!({"steps":commands})).is_err());
    assert_eq!(s.project.to_json(), before);
    assert_eq!(s.history.undo.len(), history);
    // Exact "$N" text also remains literal, while the next step still resolves its layer ID.
    let text = "1\n00:00:00,000 --> 00:00:03,000\n$20";
    let params = request(&mut s, comp, text);
    s.execute_checked("text.importSrt", params).unwrap();
    assert!(s.execute_checked("engine.batch", json!({"steps":[{"command":"layer.newText","literalParams":"yes","params":{"text":"x"}}]})).is_err());
    assert!(s.execute_checked("engine.batch", json!({"steps":[{"command":"text.importSrt","params":{}}]})).is_err());
}

fn as_written_by_javascript(value: &Value) -> Value {
    match value {
        Value::Number(number) => match number.as_f64() {
            Some(float) if number.is_f64() && float.fract() == 0.0 => json!(float as i64),
            _ => value.clone(),
        },
        Value::Array(items) => items.iter().map(as_written_by_javascript).collect(),
        Value::Object(fields) => fields.iter().map(|(key, field)| (key.clone(), as_written_by_javascript(field))).collect(),
        _ => value.clone(),
    }
}

#[test]
fn import_accepts_the_preview_after_a_round_trip_through_the_interface() {
    let (mut s, comp) = setup();
    let mut params = request(&mut s, comp, SRT);
    params["expectedPreview"] = as_written_by_javascript(&params["expectedPreview"]);
    assert_eq!(s.execute_checked("text.importSrt", params.clone()).unwrap()["imported"], 2);
    params["expectedPreview"]["cues"][0]["end"] = json!(1.5);
    assert!(s.execute_checked("text.importSrt", params).is_err());
}

#[test]
fn captions_and_texts_stay_in_front_of_the_pictures_whatever_is_selected() {
    let (mut s, comp) = setup();
    let mut add = |name: &str, time: f64, kind: l8engine_project::FootageKind| {
        let picture = kind == l8engine_project::FootageKind::Video;
        let footage = l8engine_project::Footage {
            kind,
            width: 64,
            height: 64,
            duration: l8engine_time::Tick::from_seconds_f64(1.0),
            has_video: picture,
            has_audio: !picture,
            ..Default::default()
        };
        let item = std::sync::Arc::make_mut(&mut s.project).add_item(name, l8engine_color::Label::Aqua, None, l8engine_project::ItemKind::Footage(footage));
        s.execute_checked("layer.addItem", json!({"comp":comp,"item":item.0,"time":time,"index":100})).unwrap()["layer"].as_u64().unwrap()
    };
    let (first, second, music) = (
        add("first", 0.0, l8engine_project::FootageKind::Video),
        add("second", 1.0, l8engine_project::FootageKind::Video),
        add("music", 0.0, l8engine_project::FootageKind::Audio),
    );
    let tracks = json!([{"id":"v","name":"V","kind":"video","layers":[first,second]},{"id":"a","name":"A","kind":"audio","layers":[music]}]);
    s.execute_checked("comp.setTimelineTracks", json!({"comp":comp,"tracks":tracks})).unwrap();
    let start = s.project.clone();
    let front = |s: &Session| s.active_comp().unwrap().layers.iter().position(|layer| layer.id.0 == first).unwrap();
    for selected in [music, second, first] {
        s.execute_checked("layer.select", json!({"layers":[selected]})).unwrap();
        s.execute_checked("layer.newText", json!({"comp":comp,"text":"Titel"})).unwrap();
        assert_eq!(front(&s), 1, "a title with {selected} selected");
        s.execute_checked("layer.select", json!({"layers":[selected]})).unwrap();
        let params = request(&mut s, comp, "1\n00:00:00,000 --> 00:00:00,500\nHallo\n");
        s.execute_checked("text.importSrt", params).unwrap();
        assert_eq!(front(&s), 2, "captions with {selected} selected");
        s.project = start.clone();
    }
}
