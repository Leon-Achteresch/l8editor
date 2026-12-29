use super::input::seconds;
use l8engine_engine::Session;
use l8engine_engine::geom::Vec3;
use l8engine_engine::project::{Comp, ItemId, Layer, LayerSource};
use l8engine_engine::render::EvalCtx;
use l8engine_engine::time::Tick;
use std::collections::BTreeMap;

const STEP: f64 = 0.1;
const MOST_SAMPLES: f64 = 600.0;
const OPAQUE: f64 = 0.98;
const FULL_SIZE: f64 = 0.95;
const NEARLY: f64 = 0.8;
const SLACK: f64 = 1.0;
const SHORTEST: f64 = 0.2;

struct Gap {
    from: f64,
    to: f64,
    worst: [f64; 4],
}

fn covered(context: &EvalCtx, layer: &Layer) -> [f64; 4] {
    let (width, height) = context.source_size(layer);
    let matrix = context.world_matrix(layer);
    let corners = [[0.0, 0.0], [f64::from(width), 0.0], [f64::from(width), f64::from(height)], [0.0, f64::from(height)]].map(|[x, y]| matrix.apply(Vec3::from([x, y, 0.0])));
    corners.iter().fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |all, point| [all[0].min(point.x), all[1].min(point.y), all[2].max(point.x), all[3].max(point.y)])
}

fn is_scene(context: &EvalCtx, comp: &Comp, layer: &Layer) -> bool {
    let (width, height) = context.source_size(layer);
    let large = f64::from(width) >= f64::from(comp.width) * FULL_SIZE && f64::from(height) >= f64::from(comp.height) * FULL_SIZE;
    large && matches!(layer.source, LayerSource::Comp { .. } | LayerSource::Footage { .. } | LayerSource::Solid { .. })
}

fn open_sides(bounds: [f64; 4], width: f64, height: f64) -> [f64; 4] {
    [bounds[0], bounds[1], width - bounds[2], height - bounds[3]].map(|gap| gap.max(0.0))
}

pub fn findings(session: &Session, id: ItemId, comp: &Comp) -> Vec<String> {
    let (width, height, length) = (f64::from(comp.width), f64::from(comp.height), comp.duration.seconds());
    let step = STEP.max(length / MOST_SAMPLES);
    let mut gaps: BTreeMap<u64, Gap> = BTreeMap::new();
    for index in 0..(length / step) as usize {
        let at = index as f64 * step;
        let time = Tick::from_seconds_f64(at);
        let context = EvalCtx { footage: Some(session.footage.as_ref()), expr: session.expr.as_deref(), ..EvalCtx::new(&session.project, id, comp, time) };
        let visible = |layer: &&Layer| layer.switches.video && !layer.switches.guide && !layer.is_3d() && layer.in_point <= time && layer.out_point > time;
        let scenes: Vec<&Layer> = comp.layers.iter().filter(visible).filter(|layer| is_scene(&context, comp, layer) && context.opacity(layer) >= OPAQUE).collect();
        let [layer] = scenes[..] else { continue };
        let sides = open_sides(covered(&context, layer), width, height);
        let share = ((width - sides[0] - sides[2]) / width).max(0.0) * ((height - sides[1] - sides[3]) / height).max(0.0);
        if share < NEARLY || sides.iter().all(|side| *side <= SLACK) {
            continue;
        }
        let gap = gaps.entry(layer.id.0).or_insert(Gap { from: at, to: at, worst: [0.0; 4] });
        gap.to = at + step;
        gap.worst = [0, 1, 2, 3].map(|side| gap.worst[side].max(sides[side]));
    }
    gaps.iter()
        .filter(|(_, gap)| gap.to - gap.from >= SHORTEST)
        .map(|(layer, gap)| {
            let names = ["links", "oben", "rechts", "unten"];
            let sides: Vec<String> = names.iter().zip(gap.worst).filter(|(_, side)| *side > SLACK).map(|(name, side)| format!("{name} {} px", side.ceil())).collect();
            let more = (gap.worst[0].max(gap.worst[2]) / width).max(gap.worst[1].max(gap.worst[3]) / height) * 200.0;
            format!("FEHLER {}–{} s Ebene {layer}: deckt das Bild nicht, der Rand ist zu sehen ({}). Die Ebene {} % größer skalieren.", seconds(gap.from), seconds(gap.to), sides.join(", "), more.ceil() + 1.0)
        })
        .collect()
}
