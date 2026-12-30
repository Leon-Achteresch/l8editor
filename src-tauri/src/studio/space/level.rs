use crate::studio::tools::cuts::Scenery;
use l8engine_engine::geom::{Mat3, Mat4, Vec3};
use l8engine_engine::project::{Comp, ItemId, Layer, LayerSource};
use l8engine_engine::render::three_d::camera::{CameraState, active_camera};
use l8engine_engine::render::{EvalCtx, content_box};
use l8engine_engine::time::Tick;

pub type Spot = [f64; 2];
pub type Bounds = [f64; 4];

const FLAT: f64 = 1e-6;
const NEAREST: f64 = 0.5;

pub struct Level<'a> {
    pub context: EvalCtx<'a>,
    flat: Mat3,
    lens: Mat3,
    view: CameraState,
    world: Mat4,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Space {
    pub position: [f64; 3],
    pub distance: f64,
    pub depth: f64,
    pub facing: Option<[f64; 2]>,
}

fn times(matrix: &Mat3, [x, y, w]: [f64; 3]) -> [f64; 3] {
    matrix.0.map(|row| row[0] * x + row[1] * y + row[2] * w)
}

fn cut(points: &[[f64; 3]]) -> Vec<[f64; 3]> {
    let mut out = Vec::with_capacity(points.len() + 2);
    for (index, point) in points.iter().enumerate() {
        let next = points[(index + 1) % points.len()];
        if point[2] >= NEAREST {
            out.push(*point);
        }
        if (point[2] >= NEAREST) != (next[2] >= NEAREST) {
            let share = (NEAREST - point[2]) / (next[2] - point[2]);
            out.push([0, 1, 2].map(|axis| point[axis] + (next[axis] - point[axis]) * share));
        }
    }
    out
}

pub fn around(points: &[Spot]) -> Option<Bounds> {
    let all = points.iter().fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |all, [x, y]| [all[0].min(*x), all[1].min(*y), all[2].max(*x), all[3].max(*y)]);
    all.iter().all(|value| value.is_finite()).then_some(all)
}

impl<'a> Level<'a> {
    pub fn root(scenery: &'a Scenery, id: ItemId, comp: &'a Comp, time: Tick) -> Self {
        let context = scenery.at(id, comp, time);
        Self { context, flat: Mat3::IDENTITY, lens: Mat3::IDENTITY, view: active_camera(&context), world: Mat4::IDENTITY }
    }

    pub fn inside(&self, scenery: &'a Scenery, layer: &Layer) -> Option<(ItemId, Level<'a>)> {
        let LayerSource::Comp { item } = layer.source else { return None };
        let comp = scenery.project.comp(item)?;
        let time = self.context.nested_time(layer);
        if !comp.covers(time) {
            return None;
        }
        let context = scenery.at(item, comp, time);
        let flat = self.plane(layer);
        let level = if layer.switches.collapse {
            Self { context, flat, lens: self.lens, view: self.view, world: self.world * self.context.world_matrix(layer) }
        } else {
            Self { context, flat, lens: flat, view: active_camera(&context), world: Mat4::IDENTITY }
        };
        Some((item, level))
    }

    fn placed(&self, layer: &Layer) -> Mat4 {
        self.world * self.context.world_matrix(layer)
    }

    fn projection(&self) -> Mat4 {
        self.view.projection(f64::from(self.context.comp.width), f64::from(self.context.comp.height))
    }

    fn plane(&self, layer: &Layer) -> Mat3 {
        if layer.is_3d() { self.lens * (self.projection() * self.placed(layer)).plane_to_mat3() } else { self.flat * self.context.layer_to_comp(layer).0 }
    }

    fn outline(&self, layer: &Layer, points: &[Spot]) -> Vec<Spot> {
        let matrix = self.plane(layer);
        let shown: Vec<[f64; 3]> = points.iter().map(|[x, y]| times(&matrix, [*x, *y, 1.0])).collect();
        cut(&shown).into_iter().map(|[x, y, w]| [x / w, y / w]).collect()
    }

    pub fn mapped(&self, layer: &Layer, [left, top, right, bottom]: Bounds) -> Vec<Spot> {
        self.outline(layer, &[[left, top], [right, top], [right, bottom], [left, bottom]])
    }

    pub fn shape(&self, layer: &Layer) -> Vec<Spot> {
        let Some([low, high]) = content_box(&self.context, layer).filter(|[low, high]| low.iter().chain(high).all(|value| value.is_finite()) && high[0] > low[0] && high[1] > low[1]) else { return Vec::new() };
        if !layer.is_3d() || high[2] - low[2] <= FLAT {
            return self.mapped(layer, [low[0], low[1], high[0], high[1]]);
        }
        let full = self.projection() * self.placed(layer);
        let corner = |index: usize| [0, 1, 2].map(|axis| if index >> axis & 1 == 1 { high[axis] } else { low[axis] });
        let seen: Vec<Spot> = (0..8).map(corner).filter_map(|[x, y, z]| {
            let [across, down, _, depth] = full.0.map(|row| row[0] * x + row[1] * y + row[2] * z + row[3]);
            let [x, y, w] = times(&self.lens, [across, down, depth]);
            (depth >= NEAREST).then(|| [x / w, y / w])
        }).collect();
        around(&seen).map(|[left, top, right, bottom]| vec![[left, top], [right, top], [right, bottom], [left, bottom]]).unwrap_or_default()
    }

    pub fn space(&self, layer: &Layer) -> Option<Space> {
        if !layer.is_3d() {
            return None;
        }
        let [low, high] = content_box(&self.context, layer)?;
        let world = self.placed(layer);
        let middle = world.apply(Vec3::from([0, 1, 2].map(|axis| (low[axis] + high[axis]) / 2.0)));
        let normal = self.view.view.apply_vec(world.apply_vec(Vec3::from([0.0, 0.0, -1.0]))).normalize();
        Some(Space {
            position: [middle.x, middle.y, middle.z],
            distance: (middle - self.view.eye).length(),
            depth: self.view.depth(middle),
            facing: Some([normal.x.atan2(-normal.z).to_degrees(), (-normal.y).clamp(-1.0, 1.0).asin().to_degrees()]),
        })
    }
}
