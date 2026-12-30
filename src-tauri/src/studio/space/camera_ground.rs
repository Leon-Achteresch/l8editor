use l8engine_engine::track::camtrack::geometry::fit_plane;
use l8engine_engine::track::camtrack::linalg::{M3, V3, add, cross, dot, mm, mtv, mv, norm, normalize, scale, sub};
use l8engine_engine::track::camtrack::{CameraSolve, SolvedFrame};

pub const DISTANCE: f64 = 10.0;
const TRIES: usize = 600;
const THICKNESS: f64 = 0.012;
const STEEPEST: f64 = 0.77;
const FEWEST: usize = 12;
const LEAST_SHARE: f64 = 0.08;
const BELOW_COST: f64 = 2.0;
const FARTHEST: f64 = 4.0;
const SHALLOWEST: f64 = 0.03;
const DEGENERATE: f64 = 1e-6;

struct Plane {
    point: V3,
    normal: V3,
    inliers: Vec<V3>,
}

pub struct Frame {
    origin: V3,
    axes: M3,
    scale: f64,
    pub has_ground: bool,
}

struct Draws(u64);

impl Draws {
    fn below(&mut self, most: usize) -> usize {
        self.0 = self.0.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
        ((self.0 >> 33) as usize) % most
    }
}

fn upward(frames: &[SolvedFrame]) -> V3 {
    normalize(frames.iter().fold([0.0; 3], |sum, frame| add(sum, mtv(&frame.r(), [0.0, -1.0, 0.0]))))
}

fn sound_points(solve: &CameraSolve) -> Vec<V3> {
    let mut errors: Vec<f32> = solve.points.iter().map(|point| point.error).collect();
    errors.sort_by(f32::total_cmp);
    let limit = errors.get(errors.len() / 2).map_or(f32::INFINITY, |middle| middle * 2.5);
    solve.points.iter().filter(|point| point.error <= limit).map(|point| point.pos).collect()
}

fn plane_of(points: &[V3], frames: &[SolvedFrame], up: V3) -> Option<Plane> {
    let least = FEWEST.max((points.len() as f64 * LEAST_SHARE) as usize);
    if points.len() < least {
        return None;
    }
    let eye = frames[0].center;
    let slack = |point: V3| THICKNESS * norm(sub(point, eye)).max(DEGENERATE);
    let on_plane = |point: V3, normal: V3| -> Vec<V3> { points.iter().copied().filter(|other| dot(sub(*other, point), normal).abs() <= slack(*other)).collect() };
    let mut draws = Draws(0x5EED);
    let mut best: Option<(f64, V3, V3)> = None;
    for _ in 0..TRIES {
        let [a, b, c] = [(); 3].map(|()| points[draws.below(points.len())]);
        let normal = cross(sub(b, a), sub(c, a));
        if norm(normal) < DEGENERATE {
            continue;
        }
        let normal = normalize(normal);
        let normal = if dot(normal, up) < 0.0 { scale(normal, -1.0) } else { normal };
        if dot(normal, up) < STEEPEST || frames.iter().any(|frame| dot(sub(frame.center, a), normal) <= 0.0) {
            continue;
        }
        let (mut on, mut below) = (0.0, 0.0);
        for point in points {
            let height = dot(sub(*point, a), normal);
            if height.abs() <= slack(*point) {
                on += 1.0;
            } else if height < -3.0 * slack(*point) {
                below += 1.0;
            }
        }
        let score = on - BELOW_COST * below;
        if on >= least as f64 && best.is_none_or(|(known, _, _)| score > known) {
            best = Some((score, a, normal));
        }
    }
    let (_, point, normal) = best.filter(|(score, _, _)| *score > 0.0)?;
    let (point, fitted, _) = fit_plane(&on_plane(point, normal))?;
    let normal = if dot(fitted, up) < 0.0 { scale(fitted, -1.0) } else { fitted };
    Some(Plane { point, normal, inliers: on_plane(point, normal) })
}

fn middle(mut values: Vec<f64>) -> Option<f64> {
    values.sort_by(f64::total_cmp);
    values.get(values.len() / 2).copied()
}

fn ground_origin(plane: &Plane, eye: V3, forward: V3) -> V3 {
    let reach = middle(plane.inliers.iter().map(|point| norm(sub(*point, eye))).collect()).unwrap_or(1.0);
    let slope = -dot(forward, plane.normal);
    let height = dot(sub(eye, plane.point), plane.normal);
    if slope > SHALLOWEST && height / slope <= FARTHEST * reach {
        return add(eye, scale(forward, height / slope));
    }
    let along = normalize(add(forward, scale(plane.normal, slope)));
    let foot = sub(eye, scale(plane.normal, height));
    add(foot, scale(along, (reach * reach - height * height).max(0.0).sqrt().max(height)))
}

impl Frame {
    pub fn of(solve: &CameraSolve, frames: &[SolvedFrame], tripod: bool) -> Self {
        let first = frames[0];
        let (eye, forward, up) = (first.center, mtv(&first.r(), [0.0, 0.0, 1.0]), upward(frames));
        let points = if tripod { Vec::new() } else { sound_points(solve) };
        let plane = plane_of(&points, frames, up);
        let depth = middle(points.iter().map(|point| first.to_cam(*point)[2]).filter(|depth| *depth > DEGENERATE).collect()).unwrap_or(1.0);
        let origin = plane.as_ref().map_or_else(|| add(eye, scale(forward, depth)), |plane| ground_origin(plane, eye, forward));
        let normal = plane.as_ref().map_or(up, |plane| plane.normal);
        let back = sub(eye, origin);
        let flat = |direction: V3| sub(direction, scale(normal, dot(direction, normal)));
        let toward = [flat(back), flat(mtv(&first.r(), [0.0, 1.0, 0.0])), flat([1.0, 0.0, 0.0])].into_iter().find(|direction| norm(*direction) > 1e-3).unwrap_or([0.0, 0.0, 1.0]);
        let toward = normalize(toward);
        Self { origin, axes: [cross(normal, toward), normal, toward], scale: DISTANCE / norm(back).max(DEGENERATE), has_ground: plane.is_some() }
    }

    pub fn point(&self, point: V3) -> V3 {
        scale(mv(&self.axes, sub(point, self.origin)), self.scale)
    }

    pub fn turned(&self, axes: &M3) -> M3 {
        mm(&self.axes, axes)
    }
}
