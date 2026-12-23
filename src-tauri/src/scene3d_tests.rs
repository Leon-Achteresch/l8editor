use crate::preview::{PreviewRequest, PreviewSource};
use l8engine_automation::Backend;
use serde_json::{Value, json};
use std::path::PathBuf;

const TEMPLATES: [&str; 4] = ["title", "product", "logo", "flythrough"];
const RATE: f64 = 29.97;

struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("l8-3d-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    fn file(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().to_string()
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn backend(width: u32, height: u32, duration: f64) -> Backend {
    let mut b = Backend::headless(l8engine_host::session());
    b.exec("comp.new", json!({"name": "3D", "width": width, "height": height, "duration": duration, "frameRate": RATE})).unwrap();
    b
}

fn preview(b: &mut Backend, frames: &[u32], side: u32) -> Vec<(u32, u32, Vec<u8>)> {
    let session = b.session().unwrap();
    let request = PreviewRequest {
        id: "3d".into(),
        comp: session.active_comp_id().unwrap().0,
        frames: frames.to_vec(),
        frame_rate: session.active_comp().unwrap().frame_rate.as_f64(),
        max_side: side,
        first_frame: None,
    };
    let source = PreviewSource::capture(session, &request).unwrap();
    let picture = |frame: &u32| (source.width, source.height, source.render(source.time_of(*frame, request.frame_rate)));
    frames.iter().map(picture).collect()
}

fn largest_difference(a: &[u8], b: &[u8]) -> u8 {
    assert_eq!(a.len(), b.len());
    a.chunks_exact(4).zip(b.chunks_exact(4)).flat_map(|(a, b)| (0..3).map(move |c| a[c].abs_diff(b[c]))).max().unwrap()
}

fn compare_with_export(b: &mut Backend, name: &str) {
    let folder = Folder::new(name);
    b.exec("renderQueue.export", json!({"outputs": [{"format": "png", "output": folder.file("bild.png"), "channels": "rgb"}], "wait": true})).unwrap();
    let list = b.exec("renderQueue.list", json!({})).unwrap();
    assert_eq!(list["items"][0]["status"], "Done", "{name}: {list}");
    let count = list["items"][0]["frames"].as_u64().unwrap() as u32;
    let frames: Vec<u32> = (0..count).collect();
    for (frame, (width, height, pixels)) in frames.iter().zip(preview(b, &frames, 1920)) {
        let exported = image::open(folder.file(&format!("bild_{frame:05}.png"))).unwrap().to_rgba8();
        assert_eq!(exported.dimensions(), (width, height), "{name}");
        assert_eq!(largest_difference(&exported, &pixels), 0, "{name}, Bild {frame}");
    }
}

#[test]
fn preview_and_export_show_identical_pixels_for_every_template() {
    for (width, height) in [(320, 180), (180, 320)] {
        for template in TEMPLATES {
            let mut b = backend(width, height, 0.17);
            b.exec("scene3d.template", json!({"template": template})).unwrap();
            compare_with_export(&mut b, &format!("{template}-{width}"));
        }
    }
}

#[test]
fn mixed_scenes_match_between_preview_and_export() {
    let mut b = backend(320, 180, 0.17);
    b.exec("layer.newSolid", json!({"color": "#1d3a8a"})).unwrap();
    let title = b.exec("scene3d.template", json!({"template": "title", "text": "ÄÖ", "material": "glass", "color": "#7dd3fc", "background": false})).unwrap()["layer"].clone();
    b.exec("scene3d.cameraMove", json!({"move": "orbit"})).unwrap();
    b.exec("scene3d.focus", json!({"layer": title, "blur": 50})).unwrap();
    b.exec("layer.setSwitch", json!({"layers": [title], "switch": "motionBlur", "value": true})).unwrap();
    b.exec("comp.setSwitch", json!({"switch": "motionBlur", "value": true})).unwrap();
    let cover = b.exec("layer.newSolid", json!({"color": "#ff0000", "name": "Vorn"})).unwrap()["layer"].clone();
    b.exec("layer.addMask", json!({"layer": cover, "shape": "ellipse", "rect": [10, 10, 60, 60]})).unwrap();
    b.exec("prop.set", json!({"layer": cover, "path": "transform/opacity", "value": 50})).unwrap();
    compare_with_export(&mut b, "gemischt");
}

#[test]
fn transparent_exports_keep_the_shape_of_the_3d_title() {
    let folder = Folder::new("alpha");
    let mut b = backend(320, 180, 0.1);
    b.exec("scene3d.template", json!({"template": "logo", "background": false, "duration": 0.04})).unwrap();
    b.exec("renderQueue.export", json!({"outputs": [{"format": "png", "output": folder.file("a.png"), "channels": "rgba"}], "wait": true})).unwrap();
    let last = image::open(folder.file("a_00002.png")).unwrap().to_rgba8();
    assert_eq!(last.get_pixel(2, 2).0[3], 0);
    assert_eq!(last.get_pixel(160, 90).0[3], 255);
}

#[test]
fn scenes_survive_saving_and_moving_the_project() {
    let folder = Folder::new("umzug");
    std::fs::create_dir_all(folder.file("a")).unwrap();
    let model = concat!(env!("CARGO_MANIFEST_DIR"), "/engine/crates/model/tests/fixtures/quad.glb");
    std::fs::copy(model, folder.file("a/quad.glb")).unwrap();
    let mut b = backend(320, 180, 0.2);
    b.exec("scene3d.template", json!({"template": "product", "path": folder.file("a/quad.glb"), "material": "metal", "color": "#ffaa00"})).unwrap();
    b.exec("scene3d.lighting", json!({"preset": "neon"})).unwrap();
    let before = preview(&mut b, &[0, 3], 320);
    b.exec("file.saveAs", json!({"path": folder.file("a/szene.ecproj")})).unwrap();
    std::fs::rename(folder.file("a"), folder.file("b")).unwrap();
    let mut other = Backend::headless(l8engine_host::session());
    other.exec("file.open", json!({"path": folder.file("b/szene.ecproj")})).unwrap();
    assert_eq!(other.exec("footage.missing", json!({})).unwrap()["missing"].as_array().unwrap().len(), 1);
    other.exec("file.relinkFootage", json!({"folder": folder.file("b"), "wait": true})).unwrap();
    assert!(preview(&mut other, &[0, 3], 320) == before);
}

#[test]
fn a_missing_model_file_leaves_the_rest_of_the_scene_visible() {
    let folder = Folder::new("fehlt");
    let path = folder.file("quad.glb");
    std::fs::copy(concat!(env!("CARGO_MANIFEST_DIR"), "/engine/crates/model/tests/fixtures/quad.glb"), &path).unwrap();
    let mut b = backend(320, 180, 0.2);
    b.exec("layer.newSolid", json!({"color": "#00ff00"})).unwrap();
    b.exec("scene3d.model", json!({"path": path})).unwrap();
    b.exec("file.saveAs", json!({"path": folder.file("szene.ecproj")})).unwrap();
    std::fs::remove_file(&path).unwrap();
    let mut other = Backend::headless(l8engine_host::session());
    other.exec("file.open", json!({"path": folder.file("szene.ecproj")})).unwrap();
    let (_, _, pixels) = preview(&mut other, &[0], 320).remove(0);
    assert!(pixels.chunks_exact(4).all(|p| p[..3] == [0, 255, 0]));
}

#[test]
fn full_size_4k_frames_render() {
    let mut b = backend(3840, 2160, 0.1);
    b.exec("scene3d.template", json!({"template": "title"})).unwrap();
    let session = b.session().unwrap();
    let renderer = l8engine_engine::render::Renderer::new(&session.project, session.footage.as_ref(), Default::default());
    let image = renderer.comp_frame(session.active_comp_id().unwrap(), l8engine_engine::time::Tick::ZERO);
    assert_eq!((image.width, image.height), (3840, 2160));
}

fn scene(b: &mut Backend) -> Vec<Value> {
    crate::viewer::layers(b).unwrap().as_array().unwrap().clone()
}

#[test]
fn dragging_a_3d_layer_follows_the_pointer_through_a_turned_camera() {
    let mut b = backend(1920, 1080, 2.0);
    let cube = b.exec("layer.new3dPrimitive", json!({"kind": "cube", "position": [700, 500, 400]})).unwrap()["layer"].clone();
    b.exec("layer.newCamera", json!({})).unwrap();
    b.exec("camera.orbit", json!({"yaw": 35, "pitch": -20})).unwrap();
    let find = |b: &mut Backend| scene(b).into_iter().find(|l| l["id"] == cube).unwrap();
    let before = find(&mut b);
    assert_eq!(before["editable"], true);
    let list = |v: &Value| v.as_array().unwrap().iter().map(|n| n.as_f64().unwrap()).collect::<Vec<_>>();
    let (at, right, down) = (list(&before["position"]), list(&before["space"]["right"]), list(&before["space"]["down"]));
    let (dx, dy) = (12.0, -8.0);
    let moved: Vec<f64> = (0..3).map(|k| at[k] + right[k] * dx + down[k] * dy).collect();
    b.exec("prop.set", json!({"layer": cube, "path": "transform/position", "value": moved})).unwrap();
    let after = find(&mut b);
    for (axis, wanted) in [(0, dx), (1, dy)] {
        let shift = after["space"]["pivot"][axis].as_f64().unwrap() - before["space"]["pivot"][axis].as_f64().unwrap();
        assert!((shift - wanted).abs() < 0.2, "{shift} statt {wanted}");
    }
}

#[test]
fn outlines_wrap_models_text_and_stay_available_edge_on() {
    let mut b = backend(1920, 1080, 2.0);
    let cube = b.exec("layer.new3dPrimitive", json!({"kind": "cube", "width": 200, "height": 200, "depth": 200})).unwrap()["layer"].clone();
    let quad = scene(&mut b)[0]["quad"].clone();
    let x = |corner: usize| quad[corner][0].as_f64().unwrap();
    assert!((x(0) + x(1) - 1920.0).abs() < 1.0 && x(1) - x(0) > 199.0 && x(1) - x(0) < 230.0, "{quad}");
    let text = b.exec("layer.newText", json!({"text": "Tief"})).unwrap()["layer"].clone();
    b.exec("scene3d.make3d", json!({"layers": [text]})).unwrap();
    b.exec("prop.set", json!({"layer": text, "path": "transform/rotationY", "value": 90})).unwrap();
    let ids: Vec<Value> = scene(&mut b).into_iter().map(|l| l["id"].clone()).collect();
    assert!(ids.contains(&text) && ids.contains(&cube));
}

#[test]
fn the_rotate_handle_only_turns_around_when_the_camera_is_behind_the_layer() {
    let mut b = backend(1920, 1080, 2.0);
    let cube = b.exec("layer.new3dPrimitive", json!({"kind": "cube"})).unwrap()["layer"].clone();
    let mirrored = |b: &mut Backend| scene(b)[0]["space"]["mirrored"] == true;
    assert!(!mirrored(&mut b));
    b.exec("prop.set", json!({"layer": cube, "path": "transform/rotationY", "value": 180})).unwrap();
    assert!(!mirrored(&mut b));
    b.exec("prop.set", json!({"layer": cube, "path": "transform/orientation", "value": [0, 180, 0]})).unwrap();
    assert!(mirrored(&mut b));
}

#[test]
fn live_drags_may_turn_layers_and_move_the_camera() {
    let mut b = backend(320, 180, 1.0);
    let cube = b.exec("layer.new3dPrimitive", json!({"kind": "cube", "width": 60, "height": 60, "depth": 60})).unwrap()["layer"].clone();
    b.exec("scene3d.lighting", json!({"preset": "studio"})).unwrap();
    let comp = b.session().unwrap().active_comp_id().unwrap().0;
    let still = b.render(None, Some(0.0), 320).unwrap().png;
    for steps in [
        json!([{"command": "prop.set", "params": {"layer": cube, "path": "transform/rotationY", "value": 40}}]),
        json!([{"command": "layer.newCamera", "params": {"name": "Kamera"}}, {"command": "camera.orbit", "params": {"yaw": 30, "pitch": -20}}]),
    ] {
        let (mut live, time) = crate::viewer::preview(&mut b, json!({"comp": comp, "time": 0, "batch": {"steps": steps}})).unwrap();
        assert_ne!(live.render(None, Some(time), 320).unwrap().png, still);
        assert_eq!(b.render(None, Some(0.0), 320).unwrap().png, still);
    }
}
