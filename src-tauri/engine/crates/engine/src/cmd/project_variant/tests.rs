use super::*;
use l8engine_project::{ItemKind, LayerId, Project, TimelineTrack, TimelineTrackKind, Value as PropertyValue, build};
use std::sync::Arc;

fn comp(s: &mut Session, name: &str) -> ItemId {
    ItemId(s.execute_checked("comp.new", json!({"name":name,"width":64,"height":64,"duration":2})).unwrap()["comp"].as_u64().unwrap())
}

fn add(s: &mut Session, owner: ItemId, source: ItemId) -> LayerId {
    LayerId(s.execute_checked("layer.addItem", json!({"comp":owner,"item":source})).unwrap()["layer"].as_u64().unwrap())
}

fn duplicate(s: &mut Session, root: ItemId, subcomps: &[ItemId]) -> Value {
    s.execute_checked("project.duplicate", json!({"variant":{"root":root,"subcomps":subcomps,"expectedRevision":s.revision,"confirm":true}})).unwrap()
}

fn copied(result: &Value, original: ItemId) -> ItemId {
    ItemId(result["copies"].as_array().unwrap().iter().find(|entry| entry["original"] == original.0).unwrap()["copy"].as_u64().unwrap())
}

#[test]
fn variant_shared_dag_keeps_external_sources_folders_metadata_and_roundtrips() {
    let mut s = Session::default();
    let leaf = comp(&mut s, "Leaf");
    s.execute("layer.newText", json!({"text":"Literal 🌿", "edit":false})).unwrap();
    let shared = comp(&mut s, "Shared");
    add(&mut s, shared, leaf);
    let branch = comp(&mut s, "Branch");
    add(&mut s, branch, leaf);
    add(&mut s, branch, shared);
    let root = comp(&mut s, "Root");
    add(&mut s, root, branch);
    add(&mut s, root, leaf);
    add(&mut s, root, branch);
    let external = comp(&mut s, "Other variant");
    add(&mut s, external, branch);
    let folder = s.execute("project.newFolder", json!({"name":"Sources"})).unwrap()["item"].as_u64().unwrap();
    s.execute("project.move", json!({"items":[root,branch,leaf],"folder":folder})).unwrap();
    s.execute("project.setComment", json!({"item":branch,"comment":"Keep me"})).unwrap();
    s.execute("renderQueue.add", json!({"comp":root})).unwrap();
    let before = s.project.to_json();
    let revision = s.revision;
    let history = s.history.undo.len();
    let selection = s.state.project_selection.clone();
    let preview = s.execute_checked("project.variantTree", json!({"root":root})).unwrap();
    assert_eq!(preview["nodes"].as_array().unwrap().len(), 4);
    assert_eq!(s.revision, revision);
    assert_eq!(s.history.undo.len(), history);
    assert_eq!(s.state.project_selection, selection);
    let result = duplicate(&mut s, root, &[branch, leaf]);
    let (r, b, l) = (copied(&result, root), copied(&result, branch), copied(&result, leaf));
    assert_eq!(s.project.items.len(), Project::from_json(&before).unwrap().items.len() + 3);
    let sources = |id| s.project.comp(id).unwrap().layers.iter().filter_map(|layer| layer.source.item()).collect::<Vec<_>>();
    assert_eq!(sources(r), vec![b, l, b]);
    assert_eq!(sources(b), vec![shared, l]);
    assert_eq!(sources(external), vec![branch]);
    assert_eq!(sources(shared), vec![leaf]);
    assert_eq!(sources(root), vec![branch, leaf, branch]);
    assert_eq!(s.project.item(b).unwrap().parent, Some(ItemId(folder)));
    assert_eq!(s.project.item(b).unwrap().comment, "Keep me");
    assert_eq!(s.project.item(b).unwrap().name, "Branch 2");
    assert_eq!(
        s.project.comp(l).unwrap().layers[0].props.prop("text/sourceText").unwrap().value,
        s.project.comp(leaf).unwrap().layers[0].props.prop("text/sourceText").unwrap().value
    );
    for (id, original) in Project::from_json(&before).unwrap().items {
        assert_eq!(s.project.item(id).unwrap(), &original);
    }
    assert_eq!(s.project.render_queue.len(), 1);
    assert_eq!(s.state.project_selection, vec![r]);
    assert_eq!(s.history.undo.len(), history + 1);
    let after = s.project.to_json();
    assert_eq!(Project::from_json(&after).unwrap().to_json(), after);
    s.undo();
    assert_eq!(s.project.to_json(), before);
    s.redo();
    assert_eq!(s.project.to_json(), after);
    s.execute("project.rename", json!({"item":l,"name":"Changed copy"})).unwrap();
    assert_eq!(s.project.item(leaf).unwrap().name, "Leaf");
}

#[test]
fn variant_relinks_layer_properties_keys_parent_matte_tracker_and_tracks() {
    let mut s = Session::default();
    let root = comp(&mut s, "Root");
    let a = LayerId(s.execute("layer.newNull", json!({})).unwrap()["layer"].as_u64().unwrap());
    let b = LayerId(s.execute("layer.newNull", json!({})).unwrap()["layer"].as_u64().unwrap());
    let p = Arc::make_mut(&mut s.project);
    let mut ids = build::Ids(&mut p.next_id);
    let property = ids.prop("reference", "Reference", PropertyValue::Layer(Some(a.0)));
    let uid = property.uid;
    let tracker =
        l8engine_project::tracking::tracker(&mut ids, "Tracker", l8engine_project::tracking::TrackerSettings { target: Some(a), ..Default::default() }, &[]);
    let cm = p.comp_mut(root).unwrap();
    cm.layer_mut(b).unwrap().parent = Some(a);
    cm.layer_mut(b).unwrap().track_matte = Some(l8engine_project::TrackMatte { layer: a, kind: l8engine_project::MatteKind::Luma });
    cm.layer_mut(b).unwrap().props.children.push(property.into());
    cm.layer_mut(b).unwrap().props.children.push(tracker.into());
    cm.timeline_tracks.push(TimelineTrack { id: "video1".into(), name: "Video".into(), kind: TimelineTrackKind::Video, layers: vec![b, a] });
    s.execute("prop.addKey", json!({"layer":b,"path":"reference","time":0,"value":a.0})).unwrap();
    s.execute("prop.setExpression", json!({"layer":b,"path":"transform/rotation","expression":"comp(\"Root\").layer(\"Null 1\").transform.rotation"})).unwrap();
    let result = duplicate(&mut s, root, &[]);
    let copy = s.project.comp(copied(&result, root)).unwrap();
    let new_b = copy.layers.iter().find(|l| l.parent.is_some()).unwrap();
    let new_a = copy.layers.iter().find(|l| l.parent.is_none()).unwrap();
    assert_eq!(new_b.parent, Some(new_a.id));
    assert_ne!(new_a.id, a);
    assert_eq!(new_b.track_matte.unwrap().layer, new_a.id);
    assert_eq!(new_b.props.groups().find(|g| g.tracker_settings().is_some()).unwrap().tracker_settings().unwrap().target, Some(new_a.id));
    let reference = new_b.props.prop("reference").unwrap();
    assert_ne!(reference.uid, uid);
    assert_eq!(reference.value, PropertyValue::Layer(Some(new_a.id.0)));
    assert_eq!(reference.keys.len(), 1);
    assert!(reference.keys.iter().all(|k| k.value == PropertyValue::Layer(Some(new_a.id.0))));
    assert_eq!(copy.timeline_tracks[0].layers, vec![new_b.id, new_a.id]);
    assert_eq!(
        new_b.props.prop("transform/rotation").unwrap().expr,
        s.project.comp(root).unwrap().layer(b).unwrap().props.prop("transform/rotation").unwrap().expr
    );
}

#[test]
fn variant_essential_controls_and_instance_overrides_survive_copied_and_shared_sources() {
    for copy_child in [false, true] {
        let mut s = Session::default();
        let child = comp(&mut s, "Child");
        let layer = s.execute("layer.newNull", json!({})).unwrap()["layer"].clone();
        s.execute("essential.addProperty", json!({"layer":layer,"path":"transform/opacity"})).unwrap();
        let root = comp(&mut s, "Root");
        let instance = add(&mut s, root, child);
        let control = s.project.comp(root).unwrap().layer(instance).unwrap().props.sub("essential").unwrap().children[0].match_id().to_string();
        s.execute("prop.set", json!({"layer":instance,"path":format!("essential/{control}"),"value":42})).unwrap();
        let result = duplicate(&mut s, root, if copy_child { std::slice::from_ref(&child) } else { &[] });
        let c = s.project.comp(copied(&result, root)).unwrap();
        let group = c.layers[0].props.sub("essential").unwrap();
        let prop = group.children[0].as_prop().unwrap();
        assert_eq!(prop.value, PropertyValue::Scalar(42.0));
        assert!(essential::overridden(&c.layers[0]).contains(&prop.uid));
        let new_child = if copy_child { copied(&result, child) } else { child };
        assert_eq!(c.layers[0].source.item(), Some(new_child));
        let eg = s.project.comp(new_child).unwrap().essential.as_ref().unwrap();
        assert!(essential::source_prop(&s.project, new_child, &eg.controls[0]).is_some());
        assert_eq!(Project::from_json(&s.project.to_json()).unwrap().to_json(), s.project.to_json());
    }
}

#[test]
fn variant_rejects_stale_disconnected_duplicate_missing_or_ambiguous_choices_atomically() {
    let mut s = Session::default();
    let leaf = comp(&mut s, "Leaf");
    let branch = comp(&mut s, "Branch");
    add(&mut s, branch, leaf);
    let root = comp(&mut s, "Root");
    add(&mut s, root, branch);
    let unrelated = comp(&mut s, "Other");
    let valid = json!({"variant":{"root":root,"subcomps":[branch,leaf],"expectedRevision":s.revision,"confirm":true}});
    let mut cases = vec![];
    for subs in [json!([leaf]), json!([branch, branch]), json!([root]), json!([unrelated]), json!([999999]), json!(["Branch"])] {
        let mut p = valid.clone();
        p["variant"]["subcomps"] = subs;
        cases.push(p);
    }
    for (key, value) in [("root", json!(99999)), ("expectedRevision", json!(s.revision - 1)), ("confirm", json!(false)), ("extra", json!(true))] {
        let mut p = valid.clone();
        p["variant"][key] = value;
        cases.push(p);
    }
    let mut ambiguous = valid.clone();
    ambiguous["items"] = json!([root]);
    cases.push(ambiguous);
    for params in cases {
        let before = s.project.to_json();
        let revision = s.revision;
        let history = s.history.undo.len();
        let state = s.state.project_selection.clone();
        assert!(s.execute_checked("project.duplicate", params.clone()).is_err(), "{params}");
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.revision, revision);
        assert_eq!(s.history.undo.len(), history);
        assert_eq!(s.state.project_selection, state);
    }
    let old = (*s.project).clone();
    s.replace_project(old, None);
    assert!(s.execute_checked("project.duplicate", valid).is_err());
}

#[test]
fn variant_rejects_cycles_and_dangling_comp_sources_without_mutation() {
    let mut s = Session::default();
    let child = comp(&mut s, "Child");
    let root = comp(&mut s, "Root");
    let layer = add(&mut s, root, child);
    for target in [root, ItemId(999999)] {
        Arc::make_mut(&mut s.project).comp_mut(root).unwrap().layer_mut(layer).unwrap().source = LayerSource::Comp { item: target };
        let before = s.project.to_json();
        let revision = s.revision;
        assert!(s.execute_checked("project.variantTree", json!({"root":root})).is_err());
        assert!(s.execute_checked("project.duplicate", json!({"variant":{"root":root,"subcomps":[],"expectedRevision":revision,"confirm":true}})).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.revision, revision);
    }
}

#[test]
fn variant_limits_and_normal_duplicate_contract() {
    let mut s = Session::default();
    let root = comp(&mut s, "Root");
    let child = comp(&mut s, "Child");
    add(&mut s, root, child);
    let normal = s.execute_checked("project.duplicate", json!({"items":[root]})).unwrap();
    let normal = ItemId(normal["items"][0].as_u64().unwrap());
    assert_eq!(s.project.comp(normal).unwrap().layers[0].source.item(), Some(child));
    let before = s.project.to_json();
    Arc::make_mut(&mut s.project).next_id = 9_007_199_254_740_991;
    assert!(s.execute_checked("project.duplicate", json!({"variant":{"root":root,"subcomps":[],"expectedRevision":s.revision,"confirm":true}})).is_err());
    assert_eq!(s.project.items, Project::from_json(&before).unwrap().items);
    let p = Arc::make_mut(&mut s.project);
    p.next_id = 100000;
    for n in 0..MAX_COMPS {
        let id = p.add_item(&format!("Extra {n}"), l8engine_color::Label::Red, None, ItemKind::Comp(p.comp(child).unwrap().clone().into()));
        let mut layer = p.comp(root).unwrap().layers[0].clone();
        layer.id = LayerId(p.alloc());
        layer.source = LayerSource::Comp { item: id };
        p.comp_mut(root).unwrap().layers.push(layer);
    }
    assert!(s.execute_checked("project.variantTree", json!({"root":root})).is_err());
}

#[test]
fn variant_media_replacements_keep_shared_footage_and_overrides() {
    for copy_child in [false, true] {
        let mut s = Session::default();
        let child = comp(&mut s, "Child");
        let original = ItemId(s.execute("file.importPlaceholder", json!({"name":"Original"})).unwrap()["item"].as_u64().unwrap());
        let replacement = ItemId(s.execute("file.importPlaceholder", json!({"name":"Replacement"})).unwrap()["item"].as_u64().unwrap());
        let layer = add(&mut s, child, original);
        s.execute("essential.addMedia", json!({"layer":layer})).unwrap();
        let root = comp(&mut s, "Root");
        let instance = add(&mut s, root, child);
        let control = s.project.comp(root).unwrap().layer(instance).unwrap().props.sub("essential").unwrap().children[0].match_id().to_string();
        s.execute("prop.set", json!({"layer":instance,"path":format!("essential/{control}"),"value":replacement.0})).unwrap();
        let before_original = s.project.item(original).unwrap().clone();
        let result = duplicate(&mut s, root, if copy_child { std::slice::from_ref(&child) } else { &[] });
        let c = s.project.comp(copied(&result, root)).unwrap();
        let instance = &c.layers[0];
        let prop = instance.props.sub("essential").unwrap().children[0].as_prop().unwrap();
        assert_eq!(prop.value, PropertyValue::Scalar(replacement.0 as f64));
        assert!(essential::overridden(instance).contains(&prop.uid));
        let source = instance.source.item().unwrap();
        assert_eq!(s.project.comp(source).unwrap().layers[0].source.item(), Some(original));
        assert_eq!(s.project.item(original).unwrap(), &before_original);
        assert_eq!(Project::from_json(&s.project.to_json()).unwrap().to_json(), s.project.to_json());
    }
}

#[test]
fn variant_repeated_copies_use_bounded_id_ranges_and_distinct_numbered_names() {
    let mut s = Session::default();
    let root = comp(&mut s, "Root");
    s.execute("layer.newNull", json!({})).unwrap();
    let mut previous = root;
    let range = s.project.next_id;
    for _ in 0..40 {
        let next = s.project.next_id;
        let result = duplicate(&mut s, previous, &[]);
        previous = copied(&result, previous);
        assert!(s.project.next_id - next <= range);
    }
    assert_eq!(s.project.item(previous).unwrap().name, "Root 41");
    assert_eq!(Project::from_json(&s.project.to_json()).unwrap().to_json(), s.project.to_json());
}
