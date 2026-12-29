use l8engine_color::Label;
use l8engine_keyframe::{Gradient, TextDoc, Value};
use l8engine_project::build::{self, Ids};
use l8engine_project::{Comp, ItemId, ItemKind, Project, styles};
use l8engine_time::{FrameRate, Tick};

use super::*;
use crate::{NoFootage, RenderOpts, Renderer};

#[allow(dead_code)]
#[path = "../../../../text/src/emoji/fixture.rs"]
mod fixture;

const FAMILY: &str = "Render Colors";
const SIZE: f64 = 100.0;
const RED: [f32; 4] = [1.0, 0.0, 0.0, 1.0];
const BLUE: [f32; 4] = [0.0, 0.0, 1.0, 1.0];
const GREEN: [f32; 4] = [0.0, 1.0, 0.0, 1.0];
const NOTHING: [f32; 4] = [0.0; 4];
const LOW: [f64; 2] = [0.5, -0.2];
const HIGH: [f64; 2] = [0.5, -0.6];

fn doc(text: &str) -> TextDoc {
    static FONT: std::sync::Once = std::sync::Once::new();
    FONT.call_once(|| {
        let chars = [('⭐', fixture::EMOJI_GLYPH), ('A', fixture::EMOJI_GLYPH)];
        fixture::install(FAMILY, fixture::font(FAMILY, &chars, fixture::red_with_blue_top()));
    });
    TextDoc { text: text.into(), font: FAMILY.into(), size: SIZE, fill: GREEN, ..Default::default() }
}

struct Scene {
    project: Project,
    comp: ItemId,
}

fn scene(doc: TextDoc, change: impl FnOnce(&mut Project, &mut Layer)) -> Scene {
    let mut project = Project::default();
    let mut comp = Comp::new(400, 300, FrameRate::FPS_30, Tick::from_seconds_f64(2.0));
    let mut layer = build::layer(&mut project, &comp, "Text", LayerSource::Text, (400, 300), None);
    layer.props.prop_mut("text/sourceText").unwrap().value = Value::Text(Box::new(doc));
    layer.props.prop_mut("transform/position").unwrap().value = Value::Vec2([50.0, 200.0]);
    change(&mut project, &mut layer);
    comp.layers.push(layer);
    let comp = project.add_item("Comp", Label::Sandstone, None, ItemKind::Comp(comp.into()));
    Scene { project, comp }
}

impl Scene {
    fn frame(&self, scale: f64) -> Image {
        let options = RenderOpts { scale, ..Default::default() };
        Renderer::new(&self.project, &NoFootage, options).comp_frame(self.comp, Tick::ZERO)
    }

    fn at(&self, letter: f64, [x, y]: [f64; 2]) -> [f32; 4] {
        let frame = self.frame(1.0);
        frame.get((50.0 + (letter + x) * SIZE) as i64, (200.0 + y * SIZE) as i64)
    }
}

fn close(a: [f32; 4], b: [f32; 4]) -> bool {
    a.iter().zip(b).all(|(a, b)| (a - b).abs() < 0.02)
}

fn assert_close(a: [f32; 4], b: [f32; 4], what: &str) {
    assert!(close(a, b), "{what}: {a:?} instead of {b:?}");
}

fn animate(project: &mut Project, layer: &mut Layer, kind: &str, value: Value) {
    let mut ids = Ids(&mut project.next_id);
    let mut props = build::text_anim_props(&mut ids, kind, false);
    props[0].value = value;
    let animator = build::text_animator(&mut ids, "Animator", props);
    layer.props.group_mut("text/animators").unwrap().children.push(animator.into());
}

#[test]
fn an_emoji_keeps_its_colors_beside_letters_in_the_text_color() {
    for fill in [GREEN, [1.0; 4]] {
        let scene = scene(TextDoc { fill, ..doc("A⭐") }, |_, _| {});
        assert_close(scene.at(0.0, LOW), fill, "letter");
        assert_close(scene.at(1.0, LOW), RED, "lower half");
        assert_close(scene.at(1.0, HIGH), BLUE, "upper half");
        assert_close(scene.at(1.0, [0.95, -0.4]), NOTHING, "beside");
    }
}

#[test]
fn an_emoji_fills_the_same_place_at_every_size() {
    let scene = scene(doc("⭐"), |_, _| {});
    for scale in [0.1, 0.25, 0.5, 1.0, 3.0] {
        let covered: f64 = scene.frame(scale).data.iter().map(|pixel| f64::from(pixel[3])).sum::<f64>() / (scale * scale);
        assert!((covered - 0.64 * SIZE * SIZE).abs() < 0.03 * SIZE * SIZE, "{scale}: {covered}");
    }
}

#[test]
fn rotation_scale_opacity_and_blur_act_on_the_emoji() {
    let turned = scene(doc("⭐"), |p, l| animate(p, l, "rotation", Value::Scalar(180.0)));
    assert_close(turned.at(0.0, [0.5, 0.2]), RED, "turned lower half");
    assert_close(turned.at(0.0, [0.5, 0.6]), BLUE, "turned upper half");
    assert_close(turned.at(0.0, LOW), NOTHING, "where it stood before");
    let small = scene(doc("⭐"), |p, l| animate(p, l, "scale", Value::Vec3([50.0, 50.0, 100.0])));
    assert_close(small.at(0.0, [0.5, -0.1]), RED, "small lower half");
    assert_close(small.at(0.0, [0.5, -0.6]), NOTHING, "above the small one");
    let faint = scene(doc("⭐"), |p, l| animate(p, l, "opacity", Value::Scalar(50.0)));
    assert_close(faint.at(0.0, LOW), [0.5, 0.0, 0.0, 0.5], "half visible");
    let soft = scene(doc("⭐"), |p, l| animate(p, l, "blur", Value::Vec2([40.0, 40.0])));
    let edge = soft.at(0.0, [0.08, -0.2]);
    assert!(edge[0] > 0.1 && edge[3] < 0.9, "{edge:?}");
}

#[test]
fn an_outline_runs_around_the_emoji_in_every_paint_order() {
    let black = [0.0, 0.0, 0.0, 1.0];
    for stroke_over_fill in [false, true] {
        for order in 0..3 {
            for apply_fill in [true, false] {
                let doc = TextDoc { stroke: black, stroke_width: 10.0, apply_stroke: true, apply_fill, stroke_over_fill, ..doc("⭐") };
                let scene = scene(doc, |_, l| l.props.prop_mut("text/moreOptions/fillStroke").unwrap().value = Value::Enum(order));
                assert_close(scene.at(0.0, LOW), RED, "inside");
                assert_close(scene.at(0.0, [0.12, -0.2]), RED, "just inside");
                assert_close(scene.at(0.0, [0.07, -0.2]), black, "just outside");
                assert_close(scene.at(0.0, [0.02, -0.2]), NOTHING, "far outside");
            }
        }
    }
}

#[test]
fn joined_emoji_turn_and_are_outlined_as_one() {
    let pair = "⭐\u{200D}⭐";
    let turned = scene(doc(pair), |p, l| animate(p, l, "rotation", Value::Scalar(180.0)));
    for letter in [0.0, 1.0] {
        assert_close(turned.at(letter, [0.5, 0.2]), RED, "turned");
        assert_close(turned.at(letter, LOW), NOTHING, "before");
    }
    let outline = TextDoc { stroke: [0.0, 0.0, 0.0, 1.0], stroke_width: 60.0, apply_stroke: true, ..doc(pair) };
    let outlined = scene(outline, |_, _| {});
    for x in [0.15, 0.85, 1.15, 1.85] {
        assert_close(outlined.at(0.0, [x, -0.2]), RED, "inside");
    }
    assert_close(outlined.at(0.0, [1.0, -0.2]), [0.0, 0.0, 0.0, 1.0], "between");
}

#[test]
fn a_gradient_over_the_text_leaves_the_emoji_alone() {
    let scene = scene(doc("A⭐"), |project, layer| {
        styles::add_style(layer, &mut Ids(&mut project.next_id), "gradientOverlay", &Default::default(), true).unwrap();
        let gradient = Gradient { colors: vec![(0.0, [0.0, 1.0, 1.0, 1.0])], ..Default::default() };
        layer.props.prop_mut("layerStyles/gradientOverlay/colors").unwrap().value = Value::Gradient(gradient);
    });
    assert_close(scene.at(0.0, LOW), [0.0, 1.0, 1.0, 1.0], "letter");
    assert_close(scene.at(1.0, LOW), RED, "emoji");
    assert_close(scene.at(1.0, HIGH), BLUE, "emoji top");
}

#[test]
fn the_frame_of_a_text_layer_includes_its_emoji() {
    let scene = scene(doc("A⭐"), |_, _| {});
    let comp = scene.project.comp(scene.comp).unwrap();
    let ctx = EvalCtx::new(&scene.project, scene.comp, comp, Tick::ZERO);
    let [left, top, right, bottom] = crate::content_bounds(&ctx, &comp.layers[0]).unwrap();
    assert!((left - 10.0).abs() < 1.0 && (right - 190.0).abs() < 1.0 && (top + 80.0).abs() < 1.0 && bottom.abs() < 1.0, "{left} {top} {right} {bottom}");
}

#[test]
fn characters_in_space_keep_the_emoji_colors() {
    let scene = scene(doc("⭐"), |_, _| {});
    let comp = scene.project.comp(scene.comp).unwrap();
    let ctx = EvalCtx::new(&scene.project, scene.comp, comp, Tick::ZERO);
    let planes = crate::text::per_char_planes(&ctx, &comp.layers[0], 1.0);
    let (buf, _) = &planes[0];
    let middle = |y: f64| buf.img.get((buf.offset[0]) as i64, (buf.offset[1] + y * SIZE) as i64);
    assert_eq!(planes.len(), 1);
    assert_close(middle(-0.2), RED, "lower half");
    assert_close(middle(-0.6), BLUE, "upper half");
}

#[test]
fn a_gradient_leaves_no_halo_around_a_blurred_emoji() {
    let scene = scene(doc("⭐"), |project, layer| {
        animate(project, layer, "blur", Value::Vec2([40.0, 40.0]));
        styles::add_style(layer, &mut Ids(&mut project.next_id), "gradientOverlay", &Default::default(), true).unwrap();
        let gradient = Gradient { colors: vec![(0.0, GREEN)], ..Default::default() };
        layer.props.prop_mut("layerStyles/gradientOverlay/colors").unwrap().value = Value::Gradient(gradient);
    });
    let frame = scene.frame(1.0);
    assert!(frame.data.iter().any(|pixel| pixel[3] > 0.05 && pixel[3] < 0.3));
    assert!(frame.data.iter().all(|pixel| pixel[1] < 0.02));
}
