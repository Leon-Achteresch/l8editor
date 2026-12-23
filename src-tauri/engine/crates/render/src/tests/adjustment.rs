use l8engine_color::Label;
use l8engine_keyframe::Value;
use l8engine_project::{BitDepth, Comp, ItemId, ItemKind, MatteKind, Project, TrackMatte};
use l8engine_time::{FrameRate, Tick};

use super::{add_effect, solid};
use crate::{Image, NoFootage, RenderOpts, Renderer};

const SIZE: [u32; 2] = [120, 80];
const LINEAR_16_BPC_STEP_IN_DARK_TONES: f32 = 12.92 / 32_768.0 + 1e-5;

struct Placement {
    scale: f64,
    rotation: f64,
    position: [f64; 2],
}

fn project(depth: BitDepth, linear: bool, place: &Placement, matted: bool) -> (Project, ItemId) {
    let mut p = Project::default();
    p.settings.bit_depth = depth;
    p.settings.blend_linear = linear;
    let [w, h] = SIZE;
    let comp = Comp::new(w, h, FrameRate::FPS_30, Tick::from_seconds_f64(1.0));
    let id = p.add_item("Comp", Label::Sandstone, None, ItemKind::Comp(comp.clone().into()));
    let mut everywhere = solid(&mut p, &comp, [1.0; 3], 4 * w, 4 * h);
    everywhere.switches.video = false;
    let mut look = solid(&mut p, &comp, [1.0; 3], w, h);
    look.switches.adjustment = true;
    look.track_matte = matted.then_some(TrackMatte { layer: everywhere.id, kind: MatteKind::Alpha });
    look.props.prop_mut("transform/scale").unwrap().value = Value::Vec3([place.scale, place.scale, 100.0]);
    look.props.prop_mut("transform/rotation").unwrap().value = Value::Scalar(place.rotation);
    look.props.prop_mut("transform/position").unwrap().value = Value::Vec3([place.position[0], place.position[1], 0.0]);
    let size = [w as f64, h as f64];
    add_effect(&mut p, &mut look, "ec.channel.invert", size, &[]);
    add_effect(&mut p, &mut look, "ec.blur.gaussian", size, &[("blurriness", Value::Scalar(9.0))]);
    let mut shape = solid(&mut p, &comp, [0.9, 0.3, 0.1], 50, 30);
    shape.props.prop_mut("transform/rotation").unwrap().value = Value::Scalar(20.0);
    shape.props.prop_mut("transform/opacity").unwrap().value = Value::Scalar(70.0);
    p.comp_mut(id).unwrap().layers = vec![everywhere, look, shape].into();
    (p, id)
}

fn render(p: &Project, comp: ItemId, opts: RenderOpts) -> Image {
    Renderer::new(p, &NoFootage, opts).comp_frame(comp, Tick::ZERO)
}

#[test]
fn adjusting_the_whole_frame_equals_adjusting_through_a_full_matte() {
    let centre = [60.0, 40.0];
    let places = [
        Placement { scale: 100.0, rotation: 0.0, position: centre },
        Placement { scale: 160.0, rotation: 5.0, position: centre },
        Placement { scale: 99.0, rotation: 0.0, position: centre },
        Placement { scale: 100.0, rotation: 0.0, position: [60.4, 40.0] },
        Placement { scale: 100.0, rotation: 30.0, position: [20.0, 10.0] },
    ];
    for (depth, linear) in [(BitDepth::Bpc8, false), (BitDepth::Bpc16, true), (BitDepth::Bpc32, false), (BitDepth::Bpc32, true)] {
        for (i, place) in places.iter().enumerate() {
            let (direct, comp) = project(depth, linear, place, false);
            let (matted, matted_comp) = project(depth, linear, place, true);
            for (scale, roi) in [(1.0, None), (0.5, None), (1.0, Some([10.0, 5.0, 70.0, 50.0]))] {
                let opts = RenderOpts { scale, roi, ..Default::default() };
                let (a, b) = (render(&direct, comp, opts), render(&matted, matted_comp, opts));
                assert_eq!((a.width, a.height), (b.width, b.height));
                for (k, (p, q)) in a.data.iter().zip(&b.data).enumerate() {
                    assert!(
                        p.iter().zip(q).all(|(p, q)| (p - q).abs() < LINEAR_16_BPC_STEP_IN_DARK_TONES),
                        "{depth:?} linear {linear} place {i} scale {scale} roi {roi:?} pixel {k}: {p:?} vs {q:?}"
                    );
                }
            }
        }
    }
}
