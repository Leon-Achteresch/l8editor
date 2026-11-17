use super::*;
use l8engine_time::Tick;
use std::sync::Arc;

const FILL: &str = "contents/group/contents/fill/color";
const STROKE: &str = "contents/group/contents/stroke/color";
const PRIMARY: [f64; 4] = [1.0, 0.0, 0.0, 1.0];
const UPDATED: [f64; 4] = [0.0, 1.0, 0.0, 1.0];

fn fixture() -> (Session, Target, Target) {
    let mut s = Session::new();
    s.expr_check = Some(l8engine_expr::check_syntax);
    s.expr = Some(Arc::new(l8engine_expr::Expressions));
    let comp = s.execute_checked("comp.new", json!({"name":"Fixture","width":96,"height":96,"duration":3})).unwrap()["comp"].as_u64().unwrap();
    let layer = s.execute_checked("shape.newShape", json!({"name":"Artwork","size":[64,64],"fill":[0,0,1],"stroke":[1,1,1],"strokeWidth":8})).unwrap()["layer"]
        .as_u64()
        .unwrap();
    let make = |path| Target { comp, layer, prop: s.active_comp().unwrap().layer(LayerId(layer)).unwrap().props.prop(path).unwrap().uid };
    let (fill, stroke) = (make(FILL), make(STROKE));
    (s, fill, stroke)
}

fn run(s: &mut Session, cmd: &str, params: Value) -> Value {
    s.execute_checked(cmd, params).unwrap()
}

fn preview(s: &mut Session, target: Target, choice: Value) -> Value {
    run(s, "color.rolePlan", json!({"target":target,"choice":choice}))
}

fn create(s: &mut Session, target: Target) -> Value {
    preview(s, target, json!({"kind":"new","name":"Primary","rgb":[255,0,0]}))
}

fn bind(s: &mut Session, plan: &Value) {
    assert_eq!(run(s, "color.bindRole", json!({"expectedPlan":plan,"confirmBinding":true}))["changed"], true);
}

fn get(s: &mut Session, target: Target) -> Value {
    run(s, "prop.get", json!(target))
}

fn history(s: &Session) -> (String, u64, usize) {
    (s.project.to_json(), s.revision, s.history.undo.len())
}

#[test]
fn creates_present_role_and_binds_only_explicit_paint_with_real_evaluation_pixels_and_undo() {
    let (mut s, fill, stroke) = fixture();
    let original = history(&s);
    let exception = get(&mut s, stroke);
    let plan = create(&mut s, fill);
    assert_eq!(history(&s), original);
    assert_eq!(plan["before"], json!([0.0, 0.0, 1.0, 1.0]));
    assert_eq!(plan["after"], json!(PRIMARY));
    bind(&mut s, &plan);
    assert_eq!(s.history.undo.len(), original.2 + 1);
    assert_eq!(get(&mut s, fill)["evaluated"], json!(PRIMARY));
    assert_eq!(get(&mut s, fill)["value"], plan["before"]);
    assert_eq!(get(&mut s, stroke), exception);
    let list = run(&mut s, "color.roles", json!({"target":stroke}));
    assert_eq!(list["roles"][0]["id"], plan["role"]);
    assert_eq!(list["roles"][0]["name"], "Markenfarbe · Primary");
    let linked = s.project.to_json();
    assert!(s.undo());
    assert_eq!(s.project.to_json(), original.0);
    assert!(s.redo());
    assert_eq!(s.project.to_json(), linked);

    let sample = |s: &Session| s.render(ItemId(fill.comp), Tick::ZERO, crate::RenderOpts::default()).get(48, 48);
    let first = sample(&s);
    assert!(first[0] > 0.9 && first[1] < 0.1 && first[2] < 0.1, "{first:?}");
    run(&mut s, "prop.set", json!({"comp":fill.comp,"layer":fill.layer,"path":"effects/#1/color","value":UPDATED}));
    assert_eq!(get(&mut s, fill)["evaluated"], json!(UPDATED));
    let second = sample(&s);
    assert!(second[1] > 0.9 && second[0] < 0.1 && second[2] < 0.1, "{second:?}");
    assert_eq!(get(&mut s, stroke), exception);
    assert!(s.undo());
    assert_eq!(get(&mut s, fill)["evaluated"], json!(PRIMARY));
    assert!(s.redo());
    assert_eq!(get(&mut s, fill)["evaluated"], json!(UPDATED));

    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("brand-role.ecproj");
    run(&mut s, "file.saveAs", json!({"path":file}));
    run(&mut s, "file.open", json!({"path":file}));
    assert_eq!(get(&mut s, fill)["evaluated"], json!(UPDATED));
}

#[test]
fn existing_control_on_another_layer_drives_the_explicit_stroke_and_fails_closed_on_retarget() {
    let (mut s, fill, stroke) = fixture();
    let layer = run(&mut s, "layer.newSolid", json!({"name":"Palette \"A\""}))["layer"].as_u64().unwrap();
    let effect = run(&mut s, "effect.apply", json!({"layer":layer,"effect":CONTROL}))["effects"][0].as_u64().unwrap();
    s.state.selected_layers = vec![LayerId(stroke.layer)];
    let baseline = get(&mut s, fill);
    let plan = preview(&mut s, stroke, json!({"kind":"existing","role":{"layer":layer,"effect":effect}}));
    bind(&mut s, &plan);
    assert_eq!(get(&mut s, stroke)["evaluated"], json!(PRIMARY));
    assert_eq!(get(&mut s, fill), baseline);
    let replacement = run(&mut s, "effect.duplicate", json!({"layer":layer,"effect":effect}));
    run(&mut s, "prop.set", json!({"layer":layer,"path":"effects/#1/color","value":UPDATED}));
    assert_eq!(get(&mut s, stroke)["evaluated"], json!(UPDATED));
    run(&mut s, "effect.remove", json!({"layer":layer,"effect":effect}));
    run(&mut s, "prop.renameGroup", json!({"layer":layer,"prop":replacement,"name":"Color Control"}));
    let after = get(&mut s, stroke);
    assert!(after["expressionError"].is_string());
    assert_eq!(after["evaluated"], plan["before"]);
}

#[test]
fn rejects_unconfirmed_tampered_stale_and_incompatible_plans_without_mutation() {
    let (mut s, fill, stroke) = fixture();
    let plan = create(&mut s, fill);
    let check = |s: &mut Session, expected: &Value, confirm: bool| {
        let before = history(s);
        assert!(s.execute_checked("color.bindRole", json!({"expectedPlan":expected,"confirmBinding":confirm})).is_err());
        assert_eq!(history(s), before);
    };
    check(&mut s, &plan, false);
    let mut tampered = plan.clone();
    tampered["after"] = json!(UPDATED);
    check(&mut s, &tampered, true);
    s.state.selected_layers.clear();
    check(&mut s, &plan, true);
    s.state.selected_layers = vec![LayerId(fill.layer)];
    s.script_ui.project_epoch += 1;
    check(&mut s, &plan, true);
    let plan = create(&mut s, fill);
    run(&mut s, "prop.setExpression", json!({"comp":fill.comp,"layer":stroke.layer,"prop":stroke.prop,"expression":"value","enabled":false}));
    check(&mut s, &plan, true);
    assert!(s.execute_checked("color.rolePlan", json!({"target":stroke,"choice":{"kind":"new","name":"Primary","rgb":[255,0,0]}})).is_err());
    assert_eq!(get(&mut s, stroke)["expression"], "value");
    let plan = create(&mut s, fill);
    bind(&mut s, &plan);
    check(&mut s, &plan, true);
    assert!(s.execute_checked("color.roles", json!({"target":fill})).is_err());
}

#[test]
fn rejects_animated_paint_and_non_shape_color() {
    let (mut s, fill, stroke) = fixture();
    run(&mut s, "prop.addKey", json!({"comp":fill.comp,"layer":stroke.layer,"prop":stroke.prop,"value":PRIMARY,"time":0}));
    assert!(s.execute_checked("color.roles", json!({"target":stroke})).is_err());
    let control = run(&mut s, "effect.apply", json!({"layer":fill.layer,"effect":CONTROL}));
    let prop = run(&mut s, "prop.get", json!({"layer":fill.layer,"path":format!("{}/color",control["paths"][0].as_str().unwrap())}))["uid"].as_u64().unwrap();
    assert!(s.execute_checked("color.roles", json!({"target":Target{prop,..fill}})).is_err());
}
