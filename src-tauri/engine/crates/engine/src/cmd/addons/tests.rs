use super::*;
use l8engine_project::Property;

const FORMATS: [&str; 4] = ["9:16", "4:5", "1:1", "16:9"];
const TEXTS: [&str; 9] = [
    "Hallo",
    "Größe, Übermut & Straße!",
    "Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen",
    "Los 🚀 geht 🎉 es 👩‍👩‍👧",
    "مرحبا بكم في هذا الفيديو القصير",
    "שלום לכולם וברוכים הבאים",
    "Erste Zeile\nzweite Zeile\n\nvierte Zeile",
    "$1.layer \"quoted\" \\ {x}",
    "漢字とかな",
];

fn session() -> Session {
    Session { expr: Some(Arc::new(l8engine_expr::Expressions)), ..Default::default() }
}

fn opened(rate: f64, seconds: f64) -> (Session, u64) {
    let mut s = session();
    let made = s.execute("comp.new", json!({"name": "Video", "width": 1080, "height": 1920, "frameRate": rate, "duration": seconds})).unwrap();
    (s, made["comp"].as_u64().unwrap())
}

fn comp_of(s: &Session, made: &Value) -> Comp {
    s.project.comp(ItemId(made["comp"].as_u64().unwrap())).unwrap().clone()
}

fn long_text(words: usize) -> String {
    (0..words).map(|index| if index % 9 == 8 { format!("Wort{index}.") } else { format!("Wort{index}") }).collect::<Vec<_>>().join(" ")
}

fn clip(s: &mut Session, name: &str, seconds: f64) -> u64 {
    let comp = s.execute("comp.new", json!({"name": name, "width": 640, "height": 480, "frameRate": 30, "duration": seconds, "open": false})).unwrap()["comp"]
        .as_u64()
        .unwrap();
    s.execute("layer.newSolid", json!({"comp": comp, "color": "#336699"})).unwrap();
    comp
}

fn filled(s: &mut Session, addon: &Addon) -> Map<String, Value> {
    let mut values = Map::new();
    for field in &addon.fields {
        match field.kind {
            FieldKind::Media => values.insert(field.id.clone(), json!(clip(s, &field.id, 30.0))),
            FieldKind::MediaList => values.insert(field.id.clone(), json!([clip(s, "Eins", 30.0), clip(s, "Zwei", 1.0), clip(s, "Drei", 30.0)])),
            _ => None,
        };
    }
    values
}

fn layer_of<'a>(s: &'a Session, host: u64, made: &Value) -> &'a Layer {
    s.project.comp(ItemId(host)).unwrap().layer(LayerId(made["layer"].as_u64().unwrap())).unwrap()
}

fn captions(s: &mut Session, cues: &[(f64, f64)]) {
    for (index, (from, to)) in cues.iter().enumerate() {
        let layer = s.execute("layer.newText", json!({"text": format!("Satz {index}"), "name": format!("Untertitel {}", index + 1)})).unwrap()["layer"].clone();
        s.execute("layer.timing", json!({"layers": [layer], "in": from, "out": to})).unwrap();
    }
}

fn visible_captions(s: &Session, host: u64) -> Vec<String> {
    s.project
        .comp(ItemId(host))
        .unwrap()
        .layers
        .iter()
        .filter(|layer| layer.name.starts_with("Untertitel") && layer.switches.video)
        .map(|layer| layer.name.clone())
        .collect()
}

fn key_times(property: &Property) -> Vec<Tick> {
    property.keys.iter().map(|key| key.time).collect()
}

#[test]
fn every_addon_is_easy_to_fill_in_and_easy_to_find() {
    let addons = load(ADDONS_JSON).unwrap();
    assert!(addons.len() >= 9);
    for addon in &addons {
        assert!(builder(&addon.id).is_some(), "{}", addon.id);
        assert!(addon.fields.iter().filter(|field| field.required).count() <= 3, "{}", addon.id);
        assert!(addon.fields.iter().filter(|field| field.required).all(|field| !field.more), "{}", addon.id);
        assert_eq!(catalog::search(&addon.name).first().map(|found| found.id.as_str()), Some(addon.id.as_str()));
        let format = addon.fields.iter().find(|field| field.id == "format").unwrap();
        assert!(FORMATS.iter().all(|wanted| format.allows(wanted)), "{}", addon.id);
        for field in &addon.fields {
            let known = |id: &String| addon.fields.iter().any(|other| other.id == *id);
            assert!(field.when.iter().flat_map(|when| when.keys()).all(known), "{} {}", addon.id, field.id);
            assert!(field.kind != FieldKind::Choice || field.allows(field.default.as_str().unwrap()), "{} {}", addon.id, field.id);
        }
        Values::read(addon, &Map::new(), None, &Project::default()).unwrap();
    }
}

#[test]
fn search_understands_everyday_words_in_both_languages() {
    for (words, id) in [
        ("untertitel", "karaoke"),
        ("lupe", "zoom"),
        ("vote", "poll"),
        ("zuschauer schluss", "progress"),
        ("call to action", "outro"),
        ("textmarker", "highlight"),
    ] {
        assert!(catalog::search(words).iter().any(|addon| addon.id == id), "{words}");
    }
    assert!(catalog::search("gibtesnicht").is_empty());
}

#[test]
fn defaults_work_in_every_format_and_stay_inside_the_frame_time() {
    for addon in catalog::all() {
        for format in FORMATS {
            let mut s = session();
            let mut values = filled(&mut s, addon);
            values.insert("format".into(), json!(format));
            let made = s.execute("addon.create", json!({"id": addon.id, "values": values})).unwrap_or_else(|error| panic!("{} {format}: {error}", addon.id));
            let comp = comp_of(&s, &made);
            assert_eq!([comp.width, comp.height], size_of(format), "{}", addon.id);
            assert!(!comp.layers.is_empty(), "{}", addon.id);
            assert!(comp.layers.iter().all(|layer| layer.in_point < layer.out_point && layer.out_point <= comp.duration), "{} {format}", addon.id);
            assert_eq!(s.active_comp_id(), Some(ItemId(made["comp"].as_u64().unwrap())));
        }
    }
}

#[test]
fn unusual_texts_never_break_the_marker() {
    for text in TEXTS {
        for shape in ["block", "pen", "line", "frame"] {
            let mut s = session();
            let made = s
                .execute("addon.create", json!({"id": "highlight", "values": {"text": text, "shape": shape}}))
                .unwrap_or_else(|error| panic!("{text}: {error}"));
            let comp = comp_of(&s, &made);
            let layer = comp.layers.iter().find(|layer| matches!(layer.source, LayerSource::Text)).unwrap();
            let shown = layer.props.prop("text/sourceText").unwrap().value.as_text().unwrap().text.clone();
            assert_eq!(shown, words::tidy(text));
        }
    }
}

#[test]
fn the_marker_visits_every_word_once_and_gets_faster() {
    let (mut s, _) = opened(30.0, 60.0);
    let made =
        s.execute("addon.create", json!({"id": "highlight", "values": {"text": long_text(12), "motion": "jump", "startSpeed": 2, "endSpeed": 10}})).unwrap();
    let comp = comp_of(&s, &made);
    let marker = comp.layers.iter().find(|layer| layer.name.starts_with("Marker")).unwrap();
    let times = key_times(marker.props.prop("contents/group/transform/position").unwrap());
    assert_eq!(times.len(), 12);
    let steps: Vec<i64> = times.windows(2).map(|pair| (pair[1] - pair[0]).0).collect();
    assert!(steps.windows(2).all(|pair| pair[1] <= pair[0] + comp.frame_rate.frame_duration().0), "{steps:?}");
    assert!(steps[0] > 3 * steps[steps.len() - 1]);
}

#[test]
fn two_hundred_words_become_pages_that_cover_all_words() {
    let (mut s, _) = opened(25.0, 10.0);
    let text = long_text(200);
    let made = s.execute("addon.create", json!({"id": "highlight", "values": {"text": text}})).unwrap();
    let comp = comp_of(&s, &made);
    let mut pages: Vec<&Layer> = comp.layers.iter().filter(|layer| matches!(layer.source, LayerSource::Text)).collect();
    pages.sort_by_key(|layer| layer.in_point);
    assert!(pages.len() > 2);
    let joined = pages.iter().map(|layer| layer.props.prop("text/sourceText").unwrap().value.as_text().unwrap().text.clone()).collect::<Vec<_>>().join(" ");
    assert_eq!(joined.split_whitespace().collect::<Vec<_>>(), text.split_whitespace().collect::<Vec<_>>());
    assert!(pages.windows(2).all(|pair| pair[0].out_point == pair[1].in_point));
}

#[test]
fn words_stay_inside_the_safe_area() {
    for format in FORMATS {
        let [width, height] = size_of(format).map(f64::from);
        let safe = stage::safe_area(width, height);
        let style = stage::Lettering { font: "Inter", size: 76.0, color: [1.0; 4], justify: l8engine_keyframe::Justify::Center, bold: true };
        for text in TEXTS {
            for page in words::pages(&style, text, [safe.width, safe.height], [76.0, 120.0]) {
                assert!(page.bounds.width <= safe.width + 1.0, "{format} {text}: {}", page.bounds.width);
                assert!(page.bounds.height <= safe.height + 1.0, "{format} {text}");
            }
        }
    }
}

#[test]
fn right_to_left_words_run_from_right_to_left() {
    let style = stage::Lettering { font: "Inter", size: 60.0, color: [1.0; 4], justify: l8engine_keyframe::Justify::Center, bold: true };
    let page = words::pages(&style, "שלום לכולם", [900.0, 400.0], [60.0, 60.0]).remove(0);
    assert!(page.words[0].area.x > page.words[1].area.x);
    let page = words::pages(&style, "Hallo Welt", [900.0, 400.0], [60.0, 60.0]).remove(0);
    assert!(page.words[0].area.x < page.words[1].area.x);
}

#[test]
fn creating_and_changing_are_one_undo_step_each() {
    for addon in catalog::all() {
        let (mut s, host) = opened(30.0, 20.0);
        let values = filled(&mut s, addon);
        let made = one_step(&mut s, host, "addon.create", json!({"id": addon.id, "values": values}));
        let changed = addon
            .fields
            .iter()
            .find(|field| field.kind == FieldKind::Color && !field.new_only)
            .map(|field| json!({&field.id: "#123456"}))
            .unwrap_or_else(|| json!({}));
        one_step(&mut s, host, "addon.update", json!({"layer": made["layer"], "values": changed}));
    }
}

fn one_step(s: &mut Session, host: u64, command: &str, params: Value) -> Value {
    let name = params.to_string();
    let (before, steps) = (s.project.clone(), s.history.undo.len());
    let made = s.execute(command, params).unwrap_or_else(|error| panic!("{name}: {error}"));
    assert_eq!(s.history.undo.len(), steps + 1, "{name}");
    let after = s.project.clone();
    assert!(s.undo());
    assert!(s.project.same_content(&before), "{name}");
    assert!(s.redo());
    assert!(s.project.same_content(&after), "{name}");
    assert_eq!(s.active_comp_id(), Some(ItemId(host)), "{name}");
    made
}

#[test]
fn values_survive_saving_and_changing_later_keeps_the_same_layer() {
    let (mut s, host) = opened(30.0, 30.0);
    let made = s.execute("addon.create", json!({"id": "highlight", "values": {"text": "Eins zwei drei", "color": "#FF0000"}, "at": 2})).unwrap();
    let text = s.project.to_file_json().unwrap();
    let mut s = Session { project: Arc::new(Project::from_json(&text).unwrap()), ..session() };
    s.open_comp(ItemId(host));
    let read = s.execute("addon.read", json!({"layer": made["layer"]})).unwrap();
    assert_eq!(read["values"]["text"], "Eins zwei drei");
    assert_eq!(read["values"]["color"], "#ff0000");
    assert_eq!(read["edited"], false);
    let steps = s.history.undo.len();
    let changed = s.execute("addon.update", json!({"layer": made["layer"], "values": {"text": "Ganz anderer und deutlich längerer Text als zuvor"}})).unwrap();
    assert_eq!((&changed["comp"], &changed["layer"]), (&made["comp"], &made["layer"]));
    assert_eq!(s.history.undo.len(), steps + 1);
    let comp = comp_of(&s, &changed);
    assert_eq!(comp.addon.as_ref().unwrap().values["color"], "#ff0000");
    let layer = s.project.comp(ItemId(host)).unwrap().layer(LayerId(made["layer"].as_u64().unwrap())).unwrap().clone();
    assert_eq!(layer.start_time.seconds(), 2.0);
    assert_eq!(layer.out_point, layer.start_time + comp.duration);
}

#[test]
fn changes_by_hand_are_noticed_before_they_are_replaced() {
    let (mut s, _) = opened(30.0, 30.0);
    let made = s.execute("addon.create", json!({"id": "highlight"})).unwrap();
    let inner = comp_of(&s, &made).layers.first().unwrap().id.0;
    s.execute("layer.rename", json!({"comp": made["comp"], "layer": inner, "name": "Meins"})).unwrap();
    assert_eq!(s.execute("addon.read", json!({"comp": made["comp"]})).unwrap()["edited"], true);
    let changed = s.execute("addon.update", json!({"comp": made["comp"], "values": {}})).unwrap();
    assert!(changed["notes"].as_array().unwrap().iter().any(|note| note.as_str().unwrap().contains("Eigene Änderungen")));
    assert_eq!(s.execute("addon.read", json!({"comp": made["comp"]})).unwrap()["edited"], false);
}

#[test]
fn a_short_video_grows_only_when_wanted() {
    for (extend, grows) in [(true, true), (false, false)] {
        let (mut s, host) = opened(30.0, 1.0);
        s.execute("layer.newSolid", json!({"name": "Hintergrund"})).unwrap();
        s.execute("addon.create", json!({"id": "highlight", "extend": extend})).unwrap();
        let comp = s.project.comp(ItemId(host)).unwrap();
        assert_eq!(comp.duration.seconds() > 1.0, grows);
        let background = comp.layers.iter().find(|layer| layer.name == "Hintergrund").unwrap();
        assert_eq!(background.out_point, comp.duration);
    }
}

#[test]
fn every_key_lies_on_a_frame_at_every_rate() {
    for rate in [23.976, 25.0, 29.97, 59.94] {
        let (mut s, _) = opened(rate, 20.0);
        for id in ["highlight", "words", "karaoke"] {
            let made = s.execute("addon.create", json!({"id": id})).unwrap();
            let comp = comp_of(&s, &made);
            assert_eq!(comp.frame_rate, s.active_comp().unwrap().frame_rate);
            for layer in &comp.layers {
                layer.props.walk("", &mut |path, property| {
                    let times = key_times(property);
                    assert!(times.iter().all(|time| comp.frame_rate.snap_nearest(*time) == *time), "{id} {rate} {path}");
                    assert!(times.windows(2).all(|pair| pair[0] < pair[1]), "{id} {rate} {path}");
                });
            }
        }
    }
}

#[test]
fn karaoke_takes_over_existing_captions_and_hides_the_plain_ones() {
    let (mut s, host) = opened(30.0, 10.0);
    for (index, (text, from, to)) in [("Hallo zusammen", 1.0, 2.5), ("schön dass ihr da seid", 3.0, 5.0)].into_iter().enumerate() {
        let layer = s.execute("layer.newText", json!({"text": text, "name": format!("Untertitel {}", index + 1)})).unwrap()["layer"].clone();
        s.execute("layer.timing", json!({"layers": [layer], "in": from, "out": to})).unwrap();
    }
    let made = s.execute("addon.create", json!({"id": "karaoke"})).unwrap();
    let comp = comp_of(&s, &made);
    let cues = comp.addon.as_ref().unwrap().values["cues"].as_array().unwrap().clone();
    assert_eq!(cues.len(), 2);
    assert_eq!(cues[0]["text"], "Hallo zusammen");
    assert!(comp.layers.iter().all(|layer| layer.in_point.seconds() >= 0.99));
    let plain: Vec<LayerId> =
        s.project.comp(ItemId(host)).unwrap().layers.iter().filter(|layer| layer.name.starts_with("Untertitel")).map(|layer| layer.id).collect();
    assert_eq!(plain.len(), 2);
    assert!(plain.iter().all(|id| !s.project.comp(ItemId(host)).unwrap().layer(*id).unwrap().switches.video));
    assert!(s.undo());
    assert!(plain.iter().all(|id| s.project.comp(ItemId(host)).unwrap().layer(*id).unwrap().switches.video));
}

#[test]
fn mistakes_are_explained_in_plain_words() {
    let mut s = session();
    let mut fails = |params: Value| s.execute("addon.create", params).unwrap_err().to_string();
    assert!(fails(json!({"id": "gibtesnicht"})).contains("highlight"));
    assert!(fails(json!({"id": "highlight", "values": {"text": " \n "}})).contains("Es fehlt noch: Text"));
    assert!(fails(json!({"id": "highlight", "values": {"farbe": "rot"}})).contains("`farbe`"));
    assert!(fails(json!({"id": "highlight", "values": {"startSpeed": 900}})).contains("zwischen"));
    assert!(fails(json!({"id": "highlight", "values": {"shape": "stern"}})).contains("block (Kasten)"));
    assert!(fails(json!({"id": "compare"})).contains("Vorher"));
    assert!(fails(json!({"id": "compare", "values": {"before": 9999}})).contains("gibt es im Projekt nicht"));
    assert_eq!(s.history.undo.len(), 0);
}

#[test]
fn a_missing_font_is_reported_and_kept() {
    let mut s = session();
    let made = s.execute("addon.create", json!({"id": "highlight", "values": {"font": "Gibt Es Nicht Sans"}})).unwrap();
    assert!(made["notes"][0].as_str().unwrap().contains("Gibt Es Nicht Sans"));
    assert_eq!(comp_of(&s, &made).addon.as_ref().unwrap().values["font"], "Gibt Es Nicht Sans");
}

fn clicks(period: f64, seconds: f64) -> Vec<f32> {
    let rate = 11_025.0;
    (0..(seconds * rate) as usize)
        .map(|index| {
            let since = (index as f64 / rate) % period;
            ((-since * 60.0).exp() * (since * 900.0).sin() * 0.8) as f32
        })
        .collect()
}

#[test]
fn a_clear_beat_is_found_and_words_land_on_it() {
    for tempo in [90.0, 120.0, 140.0] {
        let period = 60.0 / tempo;
        let beat = sound::understand(&clicks(period, 12.0), true).beat.unwrap_or_else(|| panic!("{tempo}"));
        let ratio = beat.period / period;
        assert!([0.5, 1.0, 2.0].iter().any(|octave| (ratio / octave - 1.0).abs() < 0.03), "{tempo}: {ratio}");
        assert!(beat.first < beat.period);
    }
}

#[test]
fn noise_and_silence_fall_back_to_the_own_tempo_with_a_note() {
    let mut seed = 7u32;
    let noise: Vec<f32> = (0..11_025 * 8)
        .map(|_| {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (f64::from(seed) / f64::from(u32::MAX) - 0.5) as f32 * 0.4
        })
        .collect();
    let heard = sound::understand(&noise, true);
    assert_eq!((heard.beat, heard.note), (None, Some(sound::NO_BEAT)));
    assert_eq!(sound::understand(&[0.0; 11_025], true).note, Some(sound::NO_SOUND));
    let (mut s, _) = opened(30.0, 10.0);
    let made = s.execute("addon.create", json!({"id": "words", "values": {"sync": "beat"}})).unwrap();
    assert_eq!(made["notes"][0], sound::NO_SOUND);
}

#[test]
fn speech_gives_words_only_where_somebody_talks() {
    let rate = 11_025.0;
    let talk: Vec<f32> = (0..(6.0 * rate) as usize)
        .map(|index| {
            let time = index as f64 / rate;
            if (1.0..2.5).contains(&time) || (4.0..5.5).contains(&time) { ((time * 1400.0).sin() * 0.3) as f32 } else { 0.0 }
        })
        .collect();
    let heard = sound::understand(&talk, false);
    assert_eq!(heard.voice.len(), 2);
    let words: Vec<String> = long_text(8).split(' ').map(String::from).collect();
    let tempo = sound::Tempo { start: 2.0, end: 2.0, pace: words::Pace::Steady, lead: true };
    let times = sound::word_times(&heard, &tempo, &words, FrameRate::FPS_30);
    assert_eq!(times.len(), 9);
    assert!(times[..8].iter().all(|time| (0.9..2.6).contains(time) || (3.9..5.6).contains(time)), "{times:?}");
}

#[test]
fn an_addon_cannot_contain_itself_or_its_video() {
    let (mut s, host) = opened(30.0, 10.0);
    let picture = clip(&mut s, "Bild", 10.0);
    let error = s.execute("addon.create", json!({"id": "zoom", "values": {"picture": host}})).unwrap_err().to_string();
    assert!(error.contains("nicht selbst enthalten"), "{error}");
    let made = s.execute("addon.create", json!({"id": "zoom", "values": {"picture": picture}})).unwrap();
    for inside in [json!(host), made["comp"].clone()] {
        let error = s.execute("addon.update", json!({"layer": made["layer"], "values": {"picture": inside}})).unwrap_err().to_string();
        assert!(error.contains("nicht selbst enthalten"), "{error}");
    }
    let alone = s.execute("addon.create", json!({"id": "zoom", "values": {"picture": picture, "format": "1:1"}})).unwrap();
    assert!(s.execute("addon.update", json!({"comp": alone["comp"], "values": {"picture": alone["comp"]}})).is_err());
}

#[test]
fn captions_outside_the_video_never_bring_back_the_example() {
    let (mut s, host) = opened(30.0, 20.0);
    captions(&mut s, &[(-3.0, -1.0), (-0.5, 1.0), (2.0, 4.0), (12.0, 14.0)]);
    s.execute("comp.settings", json!({"duration": 10})).unwrap();
    let made = s.execute("addon.create", json!({"id": "karaoke"})).unwrap();
    let cues = comp_of(&s, &made).addon.unwrap().values["cues"].clone();
    assert_eq!(cues, json!([{"text": "Satz 1", "start": 0.0, "end": 1.0}, {"text": "Satz 2", "start": 2.0, "end": 4.0}]));
    assert_eq!(visible_captions(&s, host), ["Untertitel 4", "Untertitel 1"]);
}

#[test]
fn only_captions_the_addon_took_over_are_hidden() {
    let (mut s, host) = opened(30.0, 10.0);
    captions(&mut s, &[(0.0, 2.0), (2.0, 4.0), (5.0, 7.0)]);
    s.execute("layer.newText", json!({"text": "Mein Titel", "name": "Untertitel der Karte"})).unwrap();
    let made = s.execute("addon.create", json!({"id": "karaoke", "values": {"cues": [{"text": "Satz 1", "start": 2, "end": 4}]}})).unwrap();
    assert_eq!(visible_captions(&s, host), ["Untertitel der Karte", "Untertitel 3", "Untertitel 1"]);
    assert!(made["notes"].as_array().unwrap().iter().any(|note| note.as_str().unwrap().starts_with("2 einfache Untertitel")), "{made}");
}

#[test]
fn endless_captions_and_words_stay_within_reason() {
    let (mut s, _) = opened(30.0, 600.0);
    let cues: Vec<Value> = (0..200).map(|index| json!({"text": long_text(12), "start": index * 3, "end": index * 3 + 3})).collect();
    let made = s.execute("addon.create", json!({"id": "karaoke", "values": {"cues": cues, "words": 1}})).unwrap();
    assert!(comp_of(&s, &made).layers.len() <= 2_000);
    assert!(made["notes"].as_array().unwrap().iter().any(|note| note.as_str().unwrap().contains("Wörter gleichzeitig")), "{made}");
    assert!(s.execute("addon.create", json!({"id": "words", "values": {"text": "a ".repeat(700)}})).is_err());
}

#[test]
fn a_deleted_picture_leaves_the_rest_editable() {
    let (mut s, _) = opened(30.0, 20.0);
    let pictures: Vec<u64> = ["A", "B", "C"].iter().map(|name| clip(&mut s, name, 5.0)).collect();
    let made = s.execute("addon.create", json!({"id": "carousel", "values": {"pictures": pictures}})).unwrap();
    s.execute("project.delete", json!({"items": [pictures[0]], "force": true})).unwrap();
    assert!(s.project.item(ItemId(pictures[0])).is_none());
    let read = s.execute("addon.read", json!({"layer": made["layer"]})).unwrap();
    assert_eq!((&read["values"]["pictures"], &read["placed"]), (&json!(pictures[1..]), &json!(true)));
    let changed = s.execute("addon.update", json!({"layer": made["layer"], "values": {"hold": 2}})).unwrap();
    assert_eq!(comp_of(&s, &changed).addon.unwrap().values["pictures"], json!(pictures[1..]));
}

#[test]
fn a_short_clip_waits_for_its_turn_and_then_stands_still() {
    let (mut s, _) = opened(30.0, 20.0);
    let pictures: Vec<u64> = ["A", "B", "C"].iter().map(|name| clip(&mut s, name, 1.0)).collect();
    let made = s.execute("addon.create", json!({"id": "carousel", "values": {"pictures": pictures, "hold": 2}})).unwrap();
    let comp = comp_of(&s, &made);
    let cards: Vec<&Layer> = comp.layers.iter().filter(|layer| layer.name.starts_with("Bild")).collect();
    assert_eq!(cards.len(), 3);
    for card in cards {
        assert_eq!((card.in_point, card.out_point), (Tick::ZERO, comp.duration));
        let remap = card.props.prop("timeRemap").unwrap();
        assert_eq!((remap.keys[1].time - remap.keys[0].time).seconds(), 1.0);
    }
    let last = comp.layers.iter().find(|layer| layer.name == "Bild 3").unwrap().props.prop("timeRemap").unwrap().keys[0].time;
    assert!(last.seconds() > 5.0);
}

#[test]
fn a_duplicate_can_be_changed_on_its_own_but_a_cut_layer_stays_one() {
    let (mut s, host) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "comment", "at": 1, "values": {"text": "Erster"}})).unwrap();
    s.execute("edit.duplicate", json!({"layers": [made["layer"]]})).unwrap();
    let copy = s.project.comp(ItemId(host)).unwrap().layers.iter().find(|layer| json!(layer.id.0) != made["layer"]).unwrap().id.0;
    s.execute("layer.timing", json!({"layers": [copy], "start": 8})).unwrap();
    let changed = s.execute("addon.update", json!({"layer": copy, "values": {"text": "Zweiter"}})).unwrap();
    assert_ne!(changed["comp"], made["comp"]);
    assert_eq!((&changed["layer"], &changed["start"]), (&json!(copy), &json!(8.0)));
    assert_eq!(comp_of(&s, &made).addon.unwrap().values["text"], "Erster");
    assert_eq!(s.execute("addon.read", json!({"layer": copy})).unwrap()["values"]["text"], "Zweiter");
}

fn addon_layers(s: &Session, host: u64) -> Vec<Layer> {
    s.project.comp(ItemId(host)).unwrap().layers.iter().filter(|layer| matches!(layer.source, LayerSource::Comp { .. })).cloned().collect()
}

#[test]
fn a_duplicate_in_the_same_place_is_independent_and_keeps_its_own_settings() {
    let (mut s, host) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "counter"})).unwrap();
    let id = ItemId(made["comp"].as_u64().unwrap());
    s.edit("Name", None, |project, _| {
        project.item_mut(id).unwrap().name = "Umsatz Q4".into();
        project.comp_mut(id).unwrap().enable_motion_blur = false;
        Ok(())
    })
    .unwrap();
    s.execute("edit.duplicate", json!({"layers": [made["layer"]]})).unwrap();
    let copy = addon_layers(&s, host).into_iter().find(|layer| json!(layer.id.0) != made["layer"]).unwrap().id.0;
    let changed = s.execute("addon.update", json!({"layer": copy, "values": {"number": "20.000"}})).unwrap();
    assert_ne!(changed["comp"], made["comp"]);
    assert_eq!(comp_of(&s, &made).addon.unwrap().values["number"], "10.000");
    assert!(!comp_of(&s, &changed).enable_motion_blur);
    assert_eq!(s.project.item(ItemId(changed["comp"].as_u64().unwrap())).unwrap().name, "Umsatz Q4 (2)");
}

#[test]
fn a_cut_addon_stays_one_even_when_the_parts_move_apart() {
    let (mut s, host) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "comment", "at": 1})).unwrap();
    s.execute("time.set", json!({"time": 2})).unwrap();
    s.execute("edit.splitLayer", json!({"layers": [made["layer"]]})).unwrap();
    let second = addon_layers(&s, host).into_iter().max_by_key(|layer| layer.in_point).unwrap();
    s.execute("layer.timing", json!({"layers": [second.id.0], "delta": 3})).unwrap();
    s.execute("addon.update", json!({"layer": made["layer"], "values": {"text": "Beide"}})).unwrap();
    let parts = addon_layers(&s, host);
    assert_eq!(parts.len(), 2);
    assert!(parts.iter().all(|layer| json!(layer.source.item().unwrap().0) == made["comp"]));
}

#[test]
fn changes_follow_the_tempo_and_respect_an_own_length() {
    for (factor, own_end) in [(110.0, None), (90.0, None), (100.0, Some(18.0))] {
        let (mut s, host) = opened(30.0, 20.0);
        let made = s.execute("addon.create", json!({"id": "comment", "values": {"duration": 4}})).unwrap();
        s.execute("layer.timeStretch", json!({"layers": [made["layer"]], "percent": factor})).unwrap();
        if let Some(end) = own_end {
            s.execute("layer.timing", json!({"layers": [made["layer"]], "out": end})).unwrap();
        }
        s.execute("addon.update", json!({"layer": made["layer"], "values": {"duration": 6}})).unwrap();
        let wanted = own_end.unwrap_or(6.0 * factor / 100.0);
        assert!((layer_of(&s, host, &made).out_point.seconds() - wanted).abs() < 0.05, "{factor} {wanted}: {}", layer_of(&s, host, &made).out_point.seconds());
    }
}

#[test]
fn only_what_fills_the_whole_video_grows_with_it() {
    let (mut s, host) = opened(30.0, 10.0);
    s.execute("layer.newSolid", json!({"name": "Hintergrund"})).unwrap();
    captions(&mut s, &[(8.0, 10.0)]);
    s.execute("addon.create", json!({"id": "comment", "at": 9})).unwrap();
    let comp = s.project.comp(ItemId(host)).unwrap();
    let end = |name: &str| comp.layers.iter().find(|layer| layer.name == name).unwrap().out_point.seconds();
    assert_eq!((comp.duration.seconds(), end("Hintergrund"), end("Untertitel 1")), (13.0, 13.0, 10.0));
}

#[test]
fn a_caption_box_is_never_empty() {
    let (mut s, _) = opened(30.0, 8.0);
    let cues = json!([{"text": "Heute gibt es frischen Kaffee und warmen Kuchen", "start": 0.5, "end": 3.0}, {"text": "bis acht Uhr", "start": 3.0, "end": 4.0}, {"text": "Kommt vorbei", "start": 6.0, "end": 7.0}]);
    for (style, backing) in [("box", "shadow"), ("box", "panel"), ("color", "panel")] {
        let made = s.execute("addon.create", json!({"id": "karaoke", "values": {"cues": cues, "words": 3, "style": style, "backing": backing}})).unwrap();
        let comp = comp_of(&s, &made);
        let mut shown = 0;
        for frame in 0..240 {
            let time = comp.frame_rate.tick_of(frame);
            let strength = |layer: &Layer| {
                let opacity = layer.props.prop("transform/opacity").unwrap();
                let full = opacity.keys.last().map_or(&opacity.value, |key| &key.value).as_f64();
                opacity.value_at(layer.layer_time(time)).as_f64() / full
            };
            let visible: Vec<&Layer> = comp.layers.iter().filter(|layer| layer.in_point <= time && layer.out_point > time).collect();
            let (texts, boxes): (Vec<&Layer>, Vec<&Layer>) = visible.into_iter().partition(|layer| matches!(layer.source, l8engine_project::LayerSource::Text));
            if boxes.is_empty() {
                continue;
            }
            shown += 1;
            let text = texts.iter().map(|layer| strength(layer)).fold(0.0, f64::max);
            assert!(boxes.iter().all(|layer| strength(layer) <= text + 1e-6), "{style} {backing}: an empty box in frame {frame}");
            assert!(!(20..120).contains(&frame) || text > 0.99, "{style} {backing}: the captions blink in frame {frame}");
        }
        assert!(shown > 120, "{shown}");
    }
}

#[test]
fn karaoke_never_lengthens_a_shortened_video() {
    let (mut s, host) = opened(30.0, 20.0);
    captions(&mut s, &[(1.0, 3.0), (8.0, 12.0)]);
    s.execute("comp.settings", json!({"duration": 10})).unwrap();
    s.execute("addon.create", json!({"id": "karaoke"})).unwrap();
    assert_eq!(s.project.comp(ItemId(host)).unwrap().duration.seconds(), 10.0);
}

#[test]
fn the_clip_carries_the_new_title_and_a_copied_item_counts_as_untouched() {
    let (mut s, host) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "counter"})).unwrap();
    s.execute("addon.update", json!({"layer": made["layer"], "values": {"number": "20.000"}})).unwrap();
    assert_eq!(layer_of(&s, host, &made).name, "Zähler · 20.000");
    s.execute("project.duplicate", json!({"items": [made["comp"]]})).unwrap();
    assert_eq!(s.project.comps().filter(|(_, comp)| comp.addon.is_some()).count(), 2);
    assert!(s.project.comps().all(|(_, comp)| !comp.addon_edited()));
}

#[test]
fn merging_equal_footage_keeps_the_chosen_picture() {
    let (mut s, _) = opened(30.0, 20.0);
    let [kept, doubled] = s
        .edit("Bilder", None, |project, _| {
            let still = || {
                ItemKind::Footage(l8engine_project::Footage {
                    path: "bild.png".into(),
                    width: 640,
                    height: 480,
                    has_video: true,
                    kind: l8engine_project::FootageKind::Still,
                    ..Default::default()
                })
            };
            Ok(["Eins", "Zwei"].map(|name| project.add_item(name, Label::None, None, still()).0))
        })
        .unwrap();
    let made = s.execute("addon.create", json!({"id": "zoom", "values": {"picture": doubled}})).unwrap();
    assert_eq!(s.execute("file.consolidateFootage", json!({})).unwrap()["removed"], 1);
    let comp = comp_of(&s, &made);
    assert!(!comp.addon_edited());
    assert_eq!(comp.addon.unwrap().values["picture"], json!(kept));
}

#[test]
fn an_addon_follows_its_video_when_the_size_changes() {
    let (mut s, host) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "counter"})).unwrap();
    let error = s.execute("addon.update", json!({"layer": made["layer"], "values": {"format": "1:1"}})).unwrap_err().to_string();
    assert!(error.contains("Format"), "{error}");
    s.execute("comp.settings", json!({"width": 1920, "height": 1080})).unwrap();
    s.execute("addon.update", json!({"layer": made["layer"], "values": {}})).unwrap();
    let layer = layer_of(&s, host, &made);
    let at = |name: &str| layer.props.prop(name).unwrap().value.as_vec3();
    assert_eq!(comp_of(&s, &made).width, 1920);
    assert_eq!(at("transform/anchor")[..2], [960.0, 540.0]);
}

#[test]
fn a_new_format_rebuilds_addons_instead_of_cropping_them() {
    let (mut s, host) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "highlight", "at": 2})).unwrap();
    let moved = s.execute("addon.create", json!({"id": "comment"})).unwrap();
    s.execute("prop.set", json!({"layer": moved["layer"], "path": "transform/scale", "value": [50, 50, 100]})).unwrap();
    let steps = s.history.undo.len();
    let wide = s.execute("comp.reframe", json!({"comp": host, "formats": ["16:9"]})).unwrap()["comps"][0].as_u64().unwrap();
    assert_eq!(s.history.undo.len(), steps + 1);
    let copy = s.project.comp(ItemId(wide)).unwrap();
    let sizes: Vec<(u32, bool)> =
        copy.layers.iter().map(|layer| (s.project.comp(layer.source.item().unwrap()).unwrap().width, adapts(&s.project, layer))).collect();
    assert_eq!(sizes, [(1080, false), (1920, true)]);
    let own = copy.layers.iter().find(|layer| adapts(&s.project, layer)).unwrap();
    assert_eq!(own.start_time.seconds(), 2.0);
    assert_eq!(comp_of(&s, &made).width, 1080);
    let alone = s.execute("addon.create", json!({"id": "counter", "values": {"format": "9:16"}})).unwrap();
    let square = s.execute("comp.reframe", json!({"comp": alone["comp"], "formats": ["1:1"]})).unwrap()["comps"][0].clone();
    assert_eq!(s.execute("addon.read", json!({"comp": square})).unwrap()["values"]["format"], "1:1");
}

#[test]
fn a_longer_video_takes_the_progress_bar_and_cameras_along() {
    let (mut s, host) = opened(30.0, 5.0);
    let bar = s.execute("addon.create", json!({"id": "progress"})).unwrap();
    s.execute("layer.newCamera", json!({"name": "Kamera"})).unwrap();
    s.execute("addon.create", json!({"id": "highlight", "values": {"text": long_text(40)}})).unwrap();
    let comp = s.project.comp(ItemId(host)).unwrap();
    assert!(comp.duration.seconds() > 5.0);
    assert_eq!(comp.layers.iter().find(|layer| layer.name == "Kamera").unwrap().out_point, comp.duration);
    assert_eq!(layer_of(&s, host, &bar).out_point, comp.duration);
    assert_eq!(comp_of(&s, &bar).duration, comp.duration);
}

#[test]
fn a_start_before_the_video_still_gives_a_preview() {
    let (mut s, _) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "comment", "at": 0})).unwrap();
    s.execute("layer.timing", json!({"layers": [made["layer"]], "start": -1})).unwrap();
    let shown = preview(scratch(&s), &json!({"layer": made["layer"], "values": {}})).unwrap();
    assert_eq!((shown.start, shown.over), (0.0, 0.0));
    assert_eq!(shown.behind.unwrap().1, 0.0);
}

#[test]
fn an_own_name_and_own_settings_survive_a_change() {
    let (mut s, _) = opened(30.0, 20.0);
    let made = s.execute("addon.create", json!({"id": "counter"})).unwrap();
    let id = ItemId(made["comp"].as_u64().unwrap());
    let automatic = s.project.item(id).unwrap().name.clone();
    s.execute("addon.update", json!({"layer": made["layer"], "values": {"label": "Neue Fans"}})).unwrap();
    assert!(s.project.item(id).unwrap().name.starts_with(automatic.split(" · ").next().unwrap()));
    s.edit("Name", None, |project, _| {
        project.item_mut(id).unwrap().name = "Umsatz Q4".into();
        project.comp_mut(id).unwrap().enable_motion_blur = false;
        Ok(())
    })
    .unwrap();
    s.execute("addon.update", json!({"layer": made["layer"], "values": {"color": "#ff0000"}})).unwrap();
    assert_eq!(s.project.item(id).unwrap().name, "Umsatz Q4");
    assert!(!s.project.comp(id).unwrap().enable_motion_blur);
}

#[test]
fn copies_in_other_projects_keep_their_own_pictures() {
    let (mut s, host) = opened(30.0, 20.0);
    let pictures: Vec<u64> = ["A", "B"].iter().map(|name| clip(&mut s, name, 5.0)).collect();
    let made = s.execute("addon.create", json!({"id": "carousel", "values": {"pictures": pictures}})).unwrap();
    let mut other = (*s.project).clone();
    l8engine_project::essential::offset_ids(&mut other, 1000);
    let copy = other.comp(ItemId(made["comp"].as_u64().unwrap() + 1000)).unwrap();
    assert_eq!(copy.addon.as_ref().unwrap().values["pictures"], json!(pictures.iter().map(|id| id + 1000).collect::<Vec<_>>()));
    assert!(!copy.addon_edited());
    let variant = json!({"variant": {"root": host, "subcomps": [made["comp"], pictures[0]], "expectedRevision": s.revision, "confirm": true}});
    let copies = s.execute("project.duplicate", variant).unwrap()["copies"].as_array().unwrap().clone();
    let copy_of = |id: &Value| copies.iter().find(|copy| copy["original"] == *id).unwrap()["copy"].as_u64().unwrap();
    let copy = s.project.comp(ItemId(copy_of(&made["comp"]))).unwrap();
    assert_eq!(copy.addon.as_ref().unwrap().values["pictures"], json!([copy_of(&json!(pictures[0])), pictures[1]]));
    assert!(!copy.addon_edited());
}

#[test]
fn numbers_are_never_mistaken_for_media() {
    let (mut s, host) = opened(30.0, 10.0);
    assert!((1..=12).contains(&host));
    s.execute("addon.create", json!({"id": "karaoke", "values": {"words": host}})).unwrap();
}

#[test]
fn the_end_card_covers_exactly_the_last_seconds() {
    for seconds in [2.0, 6.0] {
        let (mut s, host) = opened(30.0, 10.0);
        let made = s.execute("addon.create", json!({"id": "outro", "values": {"duration": seconds}})).unwrap();
        let comp = s.project.comp(ItemId(host)).unwrap();
        let layer = comp.layer(LayerId(made["layer"].as_u64().unwrap())).unwrap();
        assert_eq!((layer.in_point.seconds(), layer.out_point.seconds()), (10.0 - seconds, 10.0));
        assert_eq!(comp.duration.seconds(), 10.0);
    }
}

#[test]
fn grouping_layers_moves_their_keys_along() {
    let mut project = Project::default();
    let mut stage = Stage::new(&mut project, [1000, 1000], FrameRate::FPS_30, false);
    let part = stage.null("Teil", [600.0, 700.0]);
    stage.keys(part, "transform/position", &[keys::key(0.0, &[600.0, 700.0], keys::OUT), keys::key(1.0, &[800.0, 900.0], keys::OUT)]);
    stage.gather("Gruppe", &[part], [500.0, 500.0]);
    let position = stage.layer(part).unwrap().props.prop("transform/position").unwrap();
    let places: Vec<[f64; 3]> = position.keys.iter().map(|key| key.value.as_vec3()).collect();
    assert_eq!(places, [[100.0, 200.0, 0.0], [300.0, 400.0, 0.0]]);
}

#[test]
fn previews_show_the_same_layers_without_touching_the_project() {
    let (mut s, _) = opened(30.0, 10.0);
    let before = s.project.clone();
    for addon in catalog::all() {
        let shown = preview(scratch(&s), &json!({"id": addon.id})).unwrap_or_else(|error| panic!("{}: {error}", addon.id));
        assert!(!shown.times.is_empty() && shown.times.iter().all(|time| *time < shown.seconds), "{}", addon.id);
        assert!(shown.times.len() <= 130, "{}", addon.id);
    }
    assert!(Arc::ptr_eq(&s.project, &before));
    let made = s.execute("addon.create", json!({"id": "highlight"})).unwrap();
    let shown = preview(scratch(&s), &json!({"layer": made["layer"], "values": {}})).unwrap();
    assert_eq!(shown.session.project.comp(shown.comp).unwrap().layers.len(), comp_of(&s, &made).layers.len());
}

#[test]
fn names_stay_readable_when_a_title_ends_with_a_number() {
    let mut s = session();
    let mut name = |values: Value| {
        let made = s.execute("addon.create", json!({"id": "counter", "values": values})).unwrap();
        s.project.item(ItemId(made["comp"].as_u64().unwrap())).unwrap().name.clone()
    };
    assert_eq!([name(json!({"format": "9:16"})), name(json!({"format": "1:1"}))], ["Zähler · 10.000", "Zähler · 10.000 (2)"]);
    assert!(s.project.folder_named(FOLDER).is_none());
}

#[test]
fn units_get_a_space_where_people_write_one() {
    assert_eq!(["Std.", " Std.", "€", "k", ""].map(|unit| numbers::measured(4.8, unit)), ["4,8 Std.", "4,8 Std.", "4,8 €", "4,8k", "4,8"]);
}

fn shown_at(s: &Session, comp: ItemId, name: &str, seconds: f64) -> String {
    let composition = s.project.comp(comp).unwrap();
    let layer = composition.layers.iter().find(|layer| layer.name == name).unwrap();
    let ctx =
        l8engine_render::EvalCtx { expr: s.expr.as_deref(), ..l8engine_render::EvalCtx::new(&s.project, comp, composition, Tick::from_seconds_f64(seconds)) };
    ctx.value(layer, layer.props.prop("text/sourceText").unwrap()).as_text().unwrap().text.clone()
}

#[test]
fn figures_count_up_in_the_way_they_are_written() {
    for text in ["10.000", "1.234,50 €", "über 4,5 Mio.", "98 %"] {
        let mut s = session();
        let made = s.execute("addon.create", json!({"id": "counter", "values": {"number": text, "duration": 2}})).unwrap();
        let comp = ItemId(made["comp"].as_u64().unwrap());
        assert_eq!([2.1, 3.0].map(|time| shown_at(&s, comp, "Zahl", time)), [text, text]);
        assert_ne!(shown_at(&s, comp, "Zahl", 0.5), text);
    }
}

#[test]
fn poll_results_always_add_up() {
    assert_eq!(numbers::shares(&[1.0, 1.0, 1.0]).iter().sum::<f64>(), 100.0);
    assert_eq!(numbers::shares(&[0.0, 0.0]), vec![0.0, 0.0]);
    assert_eq!(numbers::shares(&[64.0, 36.0]), vec![64.0, 36.0]);
    assert_eq!(numbers::percent("98 %"), Some(98.0));
    assert_eq!(numbers::percent("rund 4,5% mehr"), Some(4.5));
    assert_eq!(numbers::percent("10.000"), None);
}

fn part(s: &mut Session, from: f64, to: f64) -> u64 {
    let layer = s.execute("layer.newText", json!({"text": "Clip"})).unwrap()["layer"].as_u64().unwrap();
    s.execute("layer.timing", json!({"layers": [layer], "in": from, "out": to})).unwrap();
    layer
}

fn cue_times(s: &Session, made: &Value) -> Vec<(f64, f64)> {
    let time = |cue: &Value, key: &str| cue[key].as_f64().unwrap();
    comp_of(s, made).addon.unwrap().values["cues"].as_array().unwrap().iter().map(|cue| (time(cue, "start"), time(cue, "end"))).collect()
}

const CUES: [(f64, f64); 4] = [(0.5, 2.0), (3.0, 5.0), (4.2, 5.8), (6.5, 8.0)];

fn karaoke(s: &mut Session) -> Value {
    let cues: Vec<Value> = CUES.iter().map(|(start, end)| json!({"text": "Hallo du da", "start": start, "end": end})).collect();
    s.execute("addon.create", json!({"id": "karaoke", "values": {"cues": cues}})).unwrap()
}

#[test]
fn karaoke_follows_the_cuts_of_its_video_in_one_undo_step() {
    let removed = vec![(0.5, 2.0), (3.0, 4.0), (4.5, 6.0)];
    let cases: [(&str, fn(&[u64]) -> Value, Vec<(f64, f64)>); 3] = [
        ("clip.rippleDelete", |parts| json!({"layers": [parts[1]]}), removed.clone()),
        ("clip.closeGaps", |parts| json!({"layers": [parts[0]]}), removed),
        ("clip.trimStart", |parts| json!({"layers": [parts[0]], "time": 1.0}), vec![(0.0, 1.0), (2.0, 4.0), (3.2, 4.8), (5.5, 7.0)]),
    ];
    for (command, params, expected) in cases {
        let (mut s, host) = opened(30.0, 12.0);
        let mut parts = vec![part(&mut s, 0.0, 4.0), part(&mut s, 4.0, 6.0), part(&mut s, 6.0, 12.0)];
        if command == "clip.closeGaps" {
            s.execute("edit.clear", json!({"layers": [parts.remove(1)]})).unwrap();
            let tracks = [json!({"id": "v", "name": "V", "kind": "video", "layers": parts})];
            s.execute("comp.setTimelineTracks", json!({"tracks": tracks})).unwrap();
        }
        let made = karaoke(&mut s);
        let before = s.project.clone();
        s.execute(command, params(&parts)).unwrap();
        assert_eq!(cue_times(&s, &made), expected, "{command}");
        let layer = layer_of(&s, host, &made);
        assert_eq!(layer.in_point, Tick::ZERO, "{command}");
        assert!((layer.out_point.seconds() - expected.last().unwrap().1).abs() < 0.04, "{command}: {:?}", layer.out_point);
        assert!(!comp_of(&s, &made).addon_edited());
        assert!(s.undo());
        assert!(s.project.same_content(&before), "{command}: one undo");
    }
}

#[test]
fn cuts_leave_karaoke_alone_that_was_changed_by_hand_or_loses_everything() {
    let (mut s, host) = opened(30.0, 12.0);
    let parts = [part(&mut s, 0.0, 4.0), part(&mut s, 4.0, 12.0)];
    let made = karaoke(&mut s);
    let inner = made["comp"].clone();
    let first = comp_of(&s, &made).layers.iter().next().unwrap().id.0;
    s.execute("layer.rename", json!({"comp": inner, "layer": first, "name": "Von Hand"})).unwrap();
    s.execute("prop.set", json!({"comp": inner, "layer": first, "path": "transform/rotation", "value": 5})).unwrap();
    assert!(comp_of(&s, &made).addon_edited());
    s.execute("clip.rippleDelete", json!({"comp": host, "layers": [parts[0]]})).unwrap();
    assert_eq!(cue_times(&s, &made), CUES);

    let (mut s, _) = opened(30.0, 12.0);
    let all = part(&mut s, 0.0, 10.0);
    part(&mut s, 10.0, 12.0);
    let made = karaoke(&mut s);
    s.execute("clip.rippleDelete", json!({"layers": [all]})).unwrap();
    assert_eq!(cue_times(&s, &made), CUES);
}

#[test]
fn a_progress_bar_over_the_whole_video_ends_with_the_shortened_video() {
    let (mut s, host) = opened(30.0, 12.0);
    let first = part(&mut s, 0.0, 4.0);
    part(&mut s, 4.0, 12.0);
    let made = s.execute("addon.create", json!({"id": "progress"})).unwrap();
    let before = s.project.clone();
    s.execute("clip.rippleDelete", json!({"layers": [first]})).unwrap();
    assert_eq!(s.project.comp(ItemId(host)).unwrap().duration.seconds(), 8.0);
    assert_eq!(layer_of(&s, host, &made).out_point.seconds(), 8.0);
    assert_eq!(comp_of(&s, &made).duration.seconds(), 8.0);
    assert!(s.undo());
    assert!(s.project.same_content(&before));
}

#[test]
fn karaoke_that_begins_inside_a_cut_or_was_trimmed_keeps_its_words_in_place() {
    let place = |s: &mut Session, made: &Value, start: f64, out: Option<f64>| {
        s.execute("layer.timing", json!({"layers": [made["layer"]], "start": start})).unwrap();
        if let Some(out) = out {
            s.execute("layer.timing", json!({"layers": [made["layer"]], "out": out})).unwrap();
        }
    };
    let shown = |s: &Session, host: u64, made: &Value| {
        let layer = layer_of(s, host, made);
        let start = layer.start_time.seconds();
        let cues: Vec<(f64, f64)> = cue_times(s, made).iter().map(|(from, to)| (from + start, to + start)).collect();
        (layer.in_point.seconds(), layer.out_point.seconds(), cues)
    };
    let (mut s, host) = opened(30.0, 20.0);
    let parts = [part(&mut s, 0.0, 3.0), part(&mut s, 3.0, 6.0), part(&mut s, 6.0, 20.0)];
    let made = karaoke(&mut s);
    place(&mut s, &made, 5.0, None);
    s.execute("clip.rippleDelete", json!({"layers": [parts[1]]})).unwrap();
    let (from, to, cues) = shown(&s, host, &made);
    assert_eq!((from, cues), (3.0, vec![(3.0, 4.0), (5.0, 7.0), (6.2, 7.8), (8.5, 10.0)]));
    assert!((to - 10.0).abs() < 0.04, "{to}");

    let (mut s, host) = opened(30.0, 20.0);
    let parts = [part(&mut s, 0.0, 3.0), part(&mut s, 3.0, 6.0), part(&mut s, 6.0, 20.0)];
    let made = karaoke(&mut s);
    place(&mut s, &made, 5.0, Some(13.0 - 1.0 / 30.0));
    s.execute("clip.rippleDelete", json!({"layers": [parts[1]]})).unwrap();
    let (_, to, _) = shown(&s, host, &made);
    assert!((to - 10.0 + 1.0 / 30.0).abs() < 0.001, "{to}");

    let (mut s, host) = opened(30.0, 20.0);
    let parts = [part(&mut s, 0.0, 2.0), part(&mut s, 2.0, 4.0), part(&mut s, 4.0, 7.0), part(&mut s, 7.0, 8.0), part(&mut s, 8.0, 20.0)];
    let made = karaoke(&mut s);
    place(&mut s, &made, 5.0, Some(9.0));
    s.execute("clip.rippleDelete", json!({"layers": [parts[1], parts[3]]})).unwrap();
    let (from, to, cues) = shown(&s, host, &made);
    assert_eq!((from, to), (3.0, 6.0));
    assert_eq!(cues[0], (3.5, 5.0));
}

#[test]
fn a_background_returns_when_a_shortened_video_grows_again() {
    let (mut s, host) = opened(30.0, 12.0);
    let ground = s.execute("layer.newSolid", json!({"color": "#336699"})).unwrap()["layer"].as_u64().unwrap();
    let (first, last) = (clip(&mut s, "Eins", 4.0), clip(&mut s, "Zwei", 30.0));
    let mut add = |item: u64, from: f64, to: f64| {
        s.execute("layer.addItem", json!({"comp": host, "item": item, "time": from})).unwrap();
        let id = s.state.selected_layers[0].0;
        s.execute("layer.timing", json!({"layers": [id], "out": to})).unwrap();
        id
    };
    let (first, last) = (add(first, 0.0, 4.0), add(last, 4.0, 12.0));
    s.execute("clip.rippleDelete", json!({"layers": [first]})).unwrap();
    assert_eq!(s.project.comp(ItemId(host)).unwrap().duration.seconds(), 8.0);
    s.execute("layer.timing", json!({"layers": [last], "out": 15, "extend": true})).unwrap();
    let comp = s.project.comp(ItemId(host)).unwrap();
    assert_eq!((comp.duration.seconds(), comp.layer(LayerId(ground)).unwrap().out_point.seconds()), (15.0, 15.0));
}
