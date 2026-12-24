use l8engine_automation::Backend;
use l8engine_engine::{
    geom::{Mat3, Mat4, Vec3},
    project::{Comp, Layer, LayerSource},
    render::{EvalCtx, budget, content_bounds, content_box, three_d},
};
use serde_json::{Value, json};
use std::panic::{AssertUnwindSafe, catch_unwind};

pub const LIVE_PREVIEW_MAX_SIDE: u32 = 640;

fn shapes_mask(path: &str) -> bool {
    matches!(
        path.split('/').collect::<Vec<_>>()[..],
        ["masks", _, "path" | "feather"]
    )
}

pub fn preview(backend: &mut Backend, params: Value) -> Result<(Backend, f64), String> {
    let time = params
        .get("time")
        .and_then(Value::as_f64)
        .filter(|t| t.is_finite() && *t >= 0.0)
        .ok_or("Ungültige Vorschauzeit")?;
    let batch = params
        .get("batch")
        .ok_or("Keine Vorschauänderung angegeben")?;
    let steps = batch
        .get("steps")
        .and_then(Value::as_array)
        .filter(|steps| steps.len() <= 512)
        .ok_or("Ungültige Vorschauänderungen")?;
    for step in steps {
        let command = step["command"].as_str().unwrap_or("");
        let path = step["params"]["path"].as_str().unwrap_or("");
        if !matches!(
            command,
            "layer.select"
                | "layer.newText"
                | "layer.setText"
                | "layer.newCamera"
                | "camera.orbit"
                | "camera.pan"
                | "camera.dolly"
        ) && !(command == "prop.set"
            && (shapes_mask(path)
                || matches!(
                    path,
                    "transform/position"
                        | "transform/positionX"
                        | "transform/positionY"
                        | "transform/positionZ"
                        | "transform/scale"
                        | "transform/rotation"
                        | "transform/rotationX"
                        | "transform/rotationY"
                )))
        {
            return Err("Dieser Befehl ist für eine temporäre Vorschau nicht zulässig".into());
        }
    }
    let session = backend
        .session()
        .ok_or("Vorschau benötigt eine lokale Engine-Sitzung")?;
    if session.active_comp_id().map(|id| json!(id.0)) != params.get("comp").cloned() {
        return Err("Die Vorschau gehört zu einer anderen Komposition".into());
    }
    // Preview edits live in a separate session: dragging never changes the project or its undo history.
    let transient = l8engine_engine::Session {
        project: session.project.clone(),
        saved_project: session.project.clone(),
        state: session.state.clone(),
        footage: session.footage.clone(),
        expr: session.expr.clone(),
        accel: session.accel.clone(),
        layer_cache: session.layer_cache.clone(),
        preview_limit: session.preview_limit,
        ..Default::default()
    };
    let mut preview = Backend::headless(transient);
    preview
        .exec("engine.batch", batch.clone())
        .map_err(|e| e.to_string())?;
    Ok((preview, time))
}

#[derive(Clone, Copy)]
struct Outline {
    quad: [[f64; 2]; 4],
    matrix: Mat3,
}

struct Space {
    outline: Outline,
    pivot: [f64; 2],
    mirrored: bool,
    right: [f64; 3],
    down: [f64; 3],
}

fn flat_outline(ctx: &EvalCtx, layer: &Layer) -> Option<Outline> {
    let bounds = content_bounds(ctx, layer)?;
    let matrix = ctx.layer_to_comp(layer).0;
    let corners = [
        [bounds[0], bounds[1]],
        [bounds[2], bounds[1]],
        [bounds[2], bounds[3]],
        [bounds[0], bounds[3]],
    ];
    let quad = corners.map(|p| {
        let q = matrix.apply(l8engine_engine::geom::vec2(p[0], p[1]));
        [q.x, q.y]
    });
    (quad.iter().flatten().all(|n| n.is_finite()) && matrix.inverse().is_some())
        .then_some(Outline { quad, matrix })
}

fn solid_space(ctx: &EvalCtx, layer: &Layer, camera: &three_d::CameraState) -> Option<Space> {
    let transform = layer.transform()?;
    let [low, high] = content_box(ctx, layer)?;
    let world = ctx.world_matrix(layer);
    let project = |corner: [f64; 3]| {
        let point = world.apply(Vec3::from(corner));
        three_d::project_point(ctx, camera, three_d::camera::arr(point))
    };
    let side = |z: f64| {
        let corners = [
            [low[0], low[1], z],
            [high[0], low[1], z],
            [high[0], high[1], z],
            [low[0], high[1], z],
        ];
        Some([
            project(corners[0])?,
            project(corners[1])?,
            project(corners[2])?,
            project(corners[3])?,
        ])
    };
    let (front, back) = (side(low[2])?, side(high[2])?);
    let quad = if low[2] == high[2] {
        front
    } else {
        let all = || front.iter().chain(&back);
        let low = [0, 1].map(|k| all().map(|p| p[k]).fold(f64::INFINITY, f64::min));
        let high = [0, 1].map(|k| all().map(|p| p[k]).fold(f64::NEG_INFINITY, f64::max));
        [low, [high[0], low[1]], high, [low[0], high[1]]]
    };
    let anchor = ctx.v3(layer, transform, "anchor", [0.0; 3]);
    let pivot = world.apply(Vec3::from(anchor));
    let [x, y] = three_d::project_point(ctx, camera, [pivot.x, pivot.y, pivot.z])?;
    let per_pixel = if camera.ortho {
        1.0
    } else {
        camera.depth(pivot)
    } / camera.zoom;
    let into_parent = three_d::camera::parent_world(ctx, layer).inverse()?;
    let step = |direction: Vec3| three_d::camera::arr(into_parent.apply_vec(direction * per_pixel));
    let (right, down) = (step(camera.right()), step(camera.down()));
    let finite = quad
        .iter()
        .flatten()
        .chain(&right)
        .chain(&down)
        .all(|n| n.is_finite());
    let flat = ctx.layer_to_comp(layer).0;
    let usable = flat.0.iter().flatten().all(|n| n.is_finite()) && flat.inverse().is_some();
    let orientation = Mat4::orientation(ctx.v3(layer, transform, "orientation", [0.0; 3]).into());
    let upright = three_d::camera::parent_world(ctx, layer) * orientation;
    let [across, along] =
        [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]].map(|axis| upright.apply_vec(Vec3::from(axis)));
    let sight = if camera.ortho {
        camera.forward()
    } else {
        pivot - camera.eye
    };
    finite.then_some(Space {
        outline: Outline {
            quad,
            matrix: if usable {
                flat
            } else {
                Mat3([
                    [1.0, 0.0, x - anchor[0]],
                    [0.0, 1.0, y - anchor[1]],
                    [0.0, 0.0, 1.0],
                ])
            },
        },
        pivot: [x, y],
        mirrored: across.cross(along).dot(sight) < 0.0,
        right,
        down,
    })
}

pub fn layers(backend: &mut Backend) -> Result<Value, String> {
    let deadline = backend
        .session()
        .and_then(|session| session.preview_deadline());
    budget::limited(deadline, || outlines(backend))
}

fn outlines(backend: &mut Backend) -> Result<Value, String> {
    let session = backend
        .session()
        .ok_or("Vorschau benötigt eine lokale Engine-Sitzung")?;
    let Some(comp) = session.active_comp() else {
        return Ok(json!([]));
    };
    let cid = session.active_comp_id().ok_or("Keine aktive Komposition")?;
    let time = session.time();
    let ctx = EvalCtx {
        expr: session.expr.as_deref(),
        footage: Some(session.footage.as_ref()),
        ..EvalCtx::new(&session.project, cid, comp, time)
    };
    let solo = comp
        .layers
        .iter()
        .any(|layer| layer.switches.solo && layer.source.is_av());
    let camera = three_d::active_camera(&ctx);
    let mut result = vec![];
    for layer in &comp.layers {
        if budget::out_of_time() {
            break;
        }
        if !layer.is_active_at(time)
            || !layer.switches.video
            || layer.is_camera()
            || layer.is_light()
            || (solo && !layer.switches.solo)
        {
            continue;
        }
        let shown = catch_unwind(AssertUnwindSafe(|| outlined(&ctx, comp, layer, &camera)));
        result.extend(shown.ok().flatten());
    }
    Ok(Value::Array(result))
}

fn outlined(
    ctx: &EvalCtx,
    comp: &Comp,
    layer: &Layer,
    camera: &three_d::CameraState,
) -> Option<Value> {
    let transform = layer.transform()?;
    let space = if layer.is_3d() {
        Some(solid_space(ctx, layer, camera)?)
    } else {
        None
    };
    let outline = match &space {
        Some(space) => space.outline,
        None => flat_outline(ctx, layer)?,
    };
    let parent = layer.parent.and_then(|id| comp.layer(id));
    let parent_matrix = parent
        .map(|p| {
            let m = ctx.world_matrix(p).0;
            Mat3([
                [m[0][0], m[0][1], m[0][3]],
                [m[1][0], m[1][1], m[1][3]],
                [0.0, 0.0, 1.0],
            ])
        })
        .unwrap_or(Mat3::IDENTITY);
    let controlled = transform.props().any(|p| p.expr.is_some());
    let editable = !layer.switches.locked
        && !controlled
        && (space.is_some()
            || parent_matrix.inverse().is_some() && parent.is_none_or(|p| !p.is_3d()));
    let text = layer
        .props
        .prop("text/sourceText")
        .and_then(|p| match ctx.value(layer, p) {
            l8engine_engine::keyframe::Value::Text(doc) => Some(doc.text),
            _ => None,
        });
    Some(json!({
        "id": layer.id.0, "quad": outline.quad, "matrix": outline.matrix.0, "parentMatrix": parent_matrix.0,
        "parent": layer.parent.map(|id| id.0),
        "anchor": ctx.v3(layer, transform, "anchor", [0.0; 3]),
        "position": ctx.position(layer, transform), "scale": ctx.v3(layer, transform, "scale", [100.0; 3]),
        "rotation": ctx.f(layer, transform, "rotation", 0.0),
        "separated": transform.get("positionX").is_some(), "editable": editable,
        "locked": layer.switches.locked, "text": text,
        "isText": matches!(layer.source, LayerSource::Text),
        "space": space.map(|space| json!({
            "pivot": space.pivot, "mirrored": space.mirrored, "right": space.right, "down": space.down,
            "rotationX": ctx.f(layer, transform, "rotationX", 0.0),
            "rotationY": ctx.f(layer, transform, "rotationY", 0.0),
        })),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> Backend {
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec(
                "comp.new",
                json!({"width":320,"height":180,"duration":5,"frameRate":30}),
            )
            .unwrap();
        backend
    }

    #[test]
    fn demo_text_outline_follows_the_committed_position() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend.exec("file.openDemoProject", json!({})).unwrap();
        let comp = backend.exec("comp.info", json!({})).unwrap();
        let id = comp["layers"]
            .as_array()
            .unwrap()
            .iter()
            .find(|layer| layer["name"] == "L8ENGINE")
            .unwrap()["id"]
            .as_u64()
            .unwrap();
        let before = layers(&mut backend).unwrap();
        let before = before
            .as_array()
            .unwrap()
            .iter()
            .find(|layer| layer["id"] == id)
            .unwrap()
            .clone();
        let position = before["position"].as_array().unwrap();
        let x = position[0].as_f64().unwrap();
        let y = position[1].as_f64().unwrap();
        let time = backend.session().unwrap().time().seconds();
        backend.exec("prop.set", json!({"layer":id,"path":"transform/position","value":[x+200.0,y-100.0,0],"time":time,"timeBase":"comp"})).unwrap();
        let after = layers(&mut backend).unwrap();
        let after = after
            .as_array()
            .unwrap()
            .iter()
            .find(|layer| layer["id"] == id)
            .unwrap();
        assert!(
            (after["quad"][0][0].as_f64().unwrap()
                - before["quad"][0][0].as_f64().unwrap()
                - 200.0)
                .abs()
                < 0.01
        );
        assert!(
            (after["quad"][0][1].as_f64().unwrap() - before["quad"][0][1].as_f64().unwrap()
                + 100.0)
                .abs()
                < 0.01
        );
    }

    #[test]
    fn live_preview_moves_pixels_without_mutating_the_project_or_undo_history() {
        let mut backend = setup();
        let id = backend
            .exec(
                "layer.newShape",
                json!({"kind":"rect","size":[40,40],"position":[80,60],"fill":"#ff0000"}),
            )
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        let cid = backend.session().unwrap().active_comp_id().unwrap().0;
        let before = backend.render(None, Some(0.0), 960).unwrap().png;
        let scene = layers(&mut backend).unwrap();
        let undo_count = backend.session().unwrap().history.undo.len();
        let params = json!({"comp":cid,"time":0,"batch":{"steps":[
            {"command":"prop.set","params":{"layer":id,"path":"transform/position","value":[200,60,0],"time":0,"timeBase":"comp"}}
        ]}});
        let (mut live, time) = preview(&mut backend, params).unwrap();
        let png = live
            .render(None, Some(time), LIVE_PREVIEW_MAX_SIDE)
            .unwrap()
            .png;
        let pixels = image::load_from_memory(&png).unwrap().to_rgba8();
        assert_eq!(pixels.get_pixel(200, 60).0, [255, 0, 0, 255]);
        assert_ne!(pixels.get_pixel(80, 60).0, [255, 0, 0, 255]);
        assert_eq!(backend.render(None, Some(0.0), 960).unwrap().png, before);
        assert_eq!(layers(&mut backend).unwrap(), scene);
        assert_eq!(backend.session().unwrap().history.undo.len(), undo_count);
        assert!(
            preview(
                &mut backend,
                json!({"comp":cid,"time":0,"batch":{"steps":[{"command":"file.save"}]}})
            )
            .is_err()
        );
    }

    #[test]
    fn tracking_makes_text_follow_moving_footage_and_undoes_as_one_step() {
        let mut backend = Backend::headless(l8engine_host::session());
        let source = backend
            .exec(
                "comp.new",
                json!({"name":"Source","width":64,"height":36,"duration":0.2,"frameRate":30}),
            )
            .unwrap()["comp"]
            .as_u64()
            .unwrap();
        backend
            .exec(
                "layer.newShape",
                json!({"kind":"rect","size":[12,12],"position":[16,18],"fill":"#ffffff"}),
            )
            .unwrap();
        backend
            .exec(
                "prop.addKey",
                json!({"path":"transform/position","time":0,"value":[16,18,0]}),
            )
            .unwrap();
        backend
            .exec(
                "prop.addKey",
                json!({"path":"transform/position","time":5.0/30.0,"value":[26,18,0]}),
            )
            .unwrap();
        backend
            .exec(
                "comp.new",
                json!({"name":"Follow","width":64,"height":36,"duration":0.2,"frameRate":30}),
            )
            .unwrap();
        let clip = backend
            .exec("layer.addItem", json!({"item":source}))
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        let text = backend
            .exec(
                "layer.newText",
                json!({"text":"Follow","position":[16,10],"size":8}),
            )
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        let original = layers(&mut backend).unwrap();
        backend.exec("engine.batch", json!({"label":"Follow Motion","steps":[
            {"command":"track.new","params":{"layer":clip,"target":text,"position":true}},
            {"command":"track.setPoint","params":{"layer":clip,"tracker":"$1.tracker","point":1,"center":[16,18],"featureSize":[20,20],"searchSize":[48,32],"attachOffset":[0,-8],"time":0}},
            {"command":"track.analyze","params":{"layer":clip,"tracker":"$1.tracker","start":0,"end":5.0/30.0,"wait":true}},
            {"command":"track.apply","params":{"layer":clip,"tracker":"$1.tracker"}}
        ]})).unwrap();
        let property = backend
            .exec(
                "prop.get",
                json!({"layer":text,"path":"transform/position"}),
            )
            .unwrap();
        let keys = property["keys"].as_array().unwrap();
        assert!(keys.len() >= 2);
        let first = &keys[0]["value"];
        let last = &keys.last().unwrap()["value"];
        assert!((first[0].as_f64().unwrap() - 16.0).abs() < 1.0);
        assert!((first[1].as_f64().unwrap() - 10.0).abs() < 1.0);
        assert!(last[0].as_f64().unwrap() - first[0].as_f64().unwrap() > 5.0);
        backend.exec("edit.undo", json!({})).unwrap();
        assert_eq!(layers(&mut backend).unwrap(), original);
    }

    #[test]
    fn viewer_bounds_follow_animation_parenting_and_undo() {
        let mut backend = setup();
        let id = backend
            .exec(
                "layer.newShape",
                json!({"kind":"rect","size":[80,40],"position":[100,60]}),
            )
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        let scene = layers(&mut backend).unwrap();
        assert_eq!(scene[0]["id"], id);
        assert_eq!(scene[0]["editable"], true);
        assert_eq!(scene[0]["quad"][0], json!([60.0, 40.0]));
        backend
            .exec(
                "prop.addKey",
                json!({"layer":id,"path":"transform/position","time":0,"value":[100,60,0]}),
            )
            .unwrap();
        backend
            .exec(
                "prop.addKey",
                json!({"layer":id,"path":"transform/position","time":2,"value":[200,100,0]}),
            )
            .unwrap();
        backend.exec("time.set", json!({"time":2})).unwrap();
        assert_eq!(
            layers(&mut backend).unwrap()[0]["position"],
            json!([200.0, 100.0, 0.0])
        );
        let parent = backend.exec("layer.newNull", json!({})).unwrap()["layer"]
            .as_u64()
            .unwrap();
        backend
            .exec("layer.setParent", json!({"layers":[id],"parent":parent}))
            .unwrap();
        let scene = layers(&mut backend).unwrap();
        let child = scene
            .as_array()
            .unwrap()
            .iter()
            .find(|l| l["id"] == id)
            .unwrap();
        assert_eq!(child["parent"], parent);
        assert_eq!(child["quad"][0], json!([160.0, 80.0]));
        backend
            .exec(
                "prop.set",
                json!({"layer":parent,"path":"transform/rotation","value":90}),
            )
            .unwrap();
        let rotated = layers(&mut backend).unwrap();
        let child = rotated
            .as_array()
            .unwrap()
            .iter()
            .find(|l| l["id"] == id)
            .unwrap();
        assert!((child["parentMatrix"][0][0].as_f64().unwrap()).abs() < 1e-8);
        backend.exec("edit.undo", json!({})).unwrap();
        assert_eq!(layers(&mut backend).unwrap(), scene);
    }

    #[test]
    fn scene_respects_visibility_lock_solo_and_layer_timing() {
        let mut backend = setup();
        let back = backend
            .exec("layer.newShape", json!({"kind":"rect"}))
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        let front = backend
            .exec("layer.newShape", json!({"kind":"ellipse"}))
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        assert_eq!(layers(&mut backend).unwrap()[0]["id"], front);
        backend
            .exec(
                "layer.setSwitch",
                json!({"layers":[front],"switch":"locked","value":true}),
            )
            .unwrap();
        let scene = layers(&mut backend).unwrap();
        assert_eq!(scene[0]["editable"], false);
        assert_eq!(scene[0]["locked"], true);
        backend
            .exec(
                "layer.setSwitch",
                json!({"layers":[back],"switch":"solo","value":true}),
            )
            .unwrap();
        let scene = layers(&mut backend).unwrap();
        assert_eq!(scene.as_array().unwrap().len(), 1);
        assert_eq!(scene[0]["id"], back);
        backend
            .exec("layer.timing", json!({"layers":[back],"in":2}))
            .unwrap();
        assert!(layers(&mut backend).unwrap().as_array().unwrap().is_empty());
    }

    #[test]
    fn text_is_editable_and_a_single_transform_batch_undoes_completely() {
        let mut backend = setup();
        let id = backend
            .exec("layer.newText", json!({"text":"Canvas","size":30}))
            .unwrap()["layer"]
            .as_u64()
            .unwrap();
        let original = layers(&mut backend).unwrap();
        assert_eq!(original[0]["text"], "Canvas");
        assert_eq!(original[0]["isText"], true);
        backend.exec("engine.batch", json!({"label":"Canvas transform","steps":[
            {"command":"prop.set","params":{"layer":id,"path":"transform/position","value":[80,60,0],"time":0,"timeBase":"comp"}},
            {"command":"prop.set","params":{"layer":id,"path":"transform/scale","value":[150,150,100],"time":0,"timeBase":"comp"}}
        ]})).unwrap();
        assert_ne!(layers(&mut backend).unwrap(), original);
        backend.exec("edit.undo", json!({})).unwrap();
        assert_eq!(layers(&mut backend).unwrap(), original);
    }

    #[test]
    fn shaping_a_mask_shows_live_without_touching_the_project() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend.exec("comp.new", json!({"width": 64, "height": 64, "duration": 1, "frameRate": 10})).unwrap();
        let layer = backend.exec("layer.newSolid", json!({"color": "#ffffff"})).unwrap()["layer"].clone();
        backend.exec("layer.addMask", json!({"layer": layer})).unwrap();
        let comp = backend.session().unwrap().active_comp_id().unwrap().0;
        let still = backend.render(None, Some(0.0), 64).unwrap().png;
        let tree = backend.exec("layer.tree", json!({"layer": layer})).unwrap();
        let masks = tree["properties"]["children"].as_array().unwrap().iter().find(|group| group["path"] == "masks").unwrap();
        let mask = masks["children"][0]["path"].as_str().unwrap().to_string();
        let corner = [0.0, 0.0];
        let triangle = json!({"t": "Path", "v": {"vertices": [[0, 0], [32, 0], [0, 32]], "in_tangents": [corner, corner, corner], "out_tangents": [corner, corner, corner], "closed": true}});
        for (path, value) in [("path", triangle), ("feather", json!([20, 20]))] {
            let batch = json!({"label": "Edit Mask", "steps": [{"command": "prop.set", "params": {"comp": comp, "layer": layer, "path": format!("{mask}/{path}"), "value": value, "time": 0, "timeBase": "comp"}}]});
            let (mut live, time) = preview(&mut backend, json!({"comp": comp, "time": 0, "batch": batch})).unwrap();
            assert_ne!(live.render(None, Some(time), 64).unwrap().png, still, "{path}");
        }
        assert_eq!(backend.render(None, Some(0.0), 64).unwrap().png, still);
        let refused = json!({"steps": [{"command": "prop.set", "params": {"layer": layer, "path": format!("{mask}/opacity"), "value": 0}}]});
        assert!(preview(&mut backend, json!({"comp": comp, "time": 0, "batch": refused})).is_err());
    }
}
