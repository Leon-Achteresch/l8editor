use super::support::*;
use crate::collab::delta;
use crate::collab::overlay::{Change, carried};
use l8engine_engine::project::{LayerId, Project};
use serde_json::json;
use std::sync::Arc;

fn three(first: impl Fn(&crate::l8engine::Engine, u64), second: impl Fn(&crate::l8engine::Engine, u64)) -> (Arc<Project>, Arc<Project>, Arc<Project>, u64) {
    let engine = studio();
    let shared = layer(&engine, "Ebene");
    layer(&engine, "Darüber");
    let own = project(&engine);
    first(&engine, shared);
    let before = project(&engine);
    second(&engine, shared);
    (own, before, project(&engine), shared)
}

fn named(project: &Project) -> Vec<String> {
    project.comps().flat_map(|(_, comp)| comp.layers.iter().map(|layer| layer.name.clone())).collect()
}

#[test]
fn a_foreign_change_lands_in_an_older_state_without_touching_the_rest() {
    let (own, before, after, shared) = three(
        |engine, layer| drop(set(engine, layer, "transform/opacity", json!(5)).unwrap()),
        |engine, layer| drop(set(engine, layer, "transform/rotation", json!(9)).unwrap()),
    );
    let merged = carried(&Change { before: &before, after: &after }, &own);
    let layer = merged.comps().next().unwrap().1.layer(LayerId(shared)).unwrap().clone();
    let number = |path: &str| layer.props.prop(path).unwrap().value.components()[0];
    assert_eq!((number("transform/opacity"), number("transform/rotation")), (100.0, 9.0));
}

#[test]
fn foreign_keyframes_effects_and_order_are_kept_side_by_side() {
    let (own, before, after, shared) = three(
        |engine, layer| {
            must(engine, "prop.addKey", json!({"layer":layer,"path":"transform/opacity","time":1,"value":10}));
            must(engine, "effect.apply", json!({"layers":[layer],"effect":BLUR_EFFECT}));
        },
        |engine, layer| {
            must(engine, "prop.addKey", json!({"layer":layer,"path":"transform/opacity","time":2,"value":20}));
            must(engine, "layer.arrange", json!({"layers":[layer],"to":"front"}));
        },
    );
    let merged = carried(&Change { before: &before, after: &after }, &own);
    let layer = merged.comps().next().unwrap().1.layer(LayerId(shared)).unwrap().clone();
    let keys: Vec<f64> = layer.props.prop("transform/opacity").unwrap().keys.iter().map(|key| key.time.seconds()).collect();
    assert_eq!((keys, layer.effects().unwrap().children.len()), (vec![2.0], 0));
    assert_eq!(named(&merged), ["Ebene", "Darüber"]);
}

#[test]
fn removed_and_added_layers_follow_and_nothing_points_into_the_void() {
    let engine = studio();
    let (low, high) = (layer(&engine, "Kind"), layer(&engine, "Eltern"));
    let own = project(&engine);
    must(&engine, "layer.setParent", json!({"layers":[low],"parent":high}));
    let before = project(&engine);
    let added = layer(&engine, "Neu");
    must(&engine, "edit.clear", json!({"layers":[high]}));
    let after = project(&engine);
    let mut grouped = (*own).clone();
    grouped.comp_mut(own.comps().next().unwrap().0.to_owned()).unwrap().clip_groups = vec![vec![LayerId(low), LayerId(high)]];
    let merged = carried(&Change { before: &before, after: &after }, &grouped);
    assert!(merged.comps().all(|(_, comp)| comp.clip_groups.is_empty()));
    assert_eq!(named(&merged), named(&after));
    assert!(merged.comps().all(|(_, comp)| comp.layers.iter().all(|layer| layer.parent.is_none())));
    assert!(merged.next_id > added);
    let back = carried(&Change { before: &after, after: &before }, &after);
    assert_eq!(named(&back), named(&before));
}

#[test]
fn a_delta_rebuilds_the_target_exactly() {
    let (own, before, after, _) = three(
        |engine, layer| drop(must(engine, "edit.duplicate", json!({"layers":[layer]}))),
        |engine, layer| {
            must(engine, "comp.new", json!({"name":"Zweite"}));
            must(engine, "project.newFolder", json!({"name":"Ordner"}));
            let _ = run(engine, "edit.clear", json!({"layers":[layer]}));
        },
    );
    for (from, to) in [(&own, &before), (&before, &after), (&after, &own), (&own, &after), (&own, &own)] {
        let sent = serde_json::to_vec(&delta::between(from, to)).unwrap();
        let mut rebuilt = (**from).clone();
        serde_json::from_slice::<delta::Delta>(&sent).unwrap().apply(&mut rebuilt).unwrap();
        assert_eq!(delta::digest(&rebuilt), delta::digest(to));
    }
    let empty = serde_json::to_vec(&delta::between(&own, &own)).unwrap();
    assert!(empty.len() < 80, "{}", String::from_utf8_lossy(&empty));
}

#[test]
fn deltas_that_do_not_fit_are_refused() {
    let engine = studio();
    layer(&engine, "Ebene");
    let comp = project(&engine).comps().next().unwrap().0.0;
    for stacks in [json!([{"comp":999,"order":[],"layers":[]}]), json!([{"comp":comp,"order":[4242],"layers":[]}])] {
        let sent = json!({"schema":1,"nextId":9,"stacks":stacks});
        assert!(serde_json::from_value::<delta::Delta>(sent).unwrap().apply(&mut (*project(&engine)).clone()).is_err());
    }
}

#[test]
fn keys_only_someone_else_touched_stay_with_their_owner() {
    let engine = studio();
    let shared = layer(&engine, "Ebene");
    let key = |time: u64| drop(must(&engine, "prop.addKey", json!({"layer":shared,"path":"transform/opacity","time":time,"value":20})));
    let empty = project(&engine);
    key(1);
    let own = project(&engine);
    must(&engine, "edit.undo", json!({}));
    key(2);
    let after = project(&engine);
    let times = |project: &Project| -> Vec<f64> {
        let layer = project.comps().next().unwrap().1.layer(LayerId(shared)).unwrap();
        layer.props.prop("transform/opacity").unwrap().keys.iter().map(|key| key.time.seconds()).collect()
    };
    assert_eq!(times(&carried(&Change { before: &empty, after: &after }, &own)), [1.0, 2.0]);
    let both = carried(&Change { before: &empty, after: &after }, &own);
    assert_eq!(times(&carried(&Change { before: &after, after: &empty }, &both)), [1.0]);
}

#[test]
fn an_undone_step_never_ties_layers_or_compositions_into_a_loop() {
    let engine = studio();
    let (low, high) = (layer(&engine, "Kind"), layer(&engine, "Eltern"));
    must(&engine, "layer.setParent", json!({"layers":[low],"parent":high}));
    let own = project(&engine);
    must(&engine, "layer.setParent", json!({"layers":[low],"parent":null}));
    let before = project(&engine);
    must(&engine, "layer.setParent", json!({"layers":[high],"parent":low}));
    let after = project(&engine);
    let merged = carried(&Change { before: &before, after: &after }, &own);
    let comp = merged.comps().next().unwrap().1;
    let parent = |id: u64| comp.layer(LayerId(id)).unwrap().parent;
    assert!(parent(low).is_none() || parent(high).is_none());

    let engine = studio();
    let outer = must(&engine, "project.summary", json!({}))["activeComp"].as_u64().unwrap();
    let inner = must(&engine, "comp.new", json!({"name":"Innen","width":100,"height":100}))["comp"].as_u64().unwrap();
    let place = |into: u64, item: u64| must(&engine, "layer.addItem", json!({"comp":into,"item":item}))["layer"].as_u64().unwrap();
    let nested = place(outer, inner);
    let own = project(&engine);
    must(&engine, "edit.clear", json!({"comp":outer,"layers":[nested]}));
    let before = project(&engine);
    place(inner, outer);
    let after = project(&engine);
    let merged = carried(&Change { before: &before, after: &after }, &own);
    let id = |id: u64| l8engine_engine::project::ItemId(id);
    let holds = |outer: u64, inner: u64| merged.comp(id(outer)).unwrap().layers.iter().any(|layer| layer.source.item() == Some(id(inner)));
    assert!(!(holds(outer, inner) && holds(inner, outer)));
}
