use super::*;
use crate::reference::footage::CANCELLED;
use crate::studio::space::level::Spot;
use crate::studio::space::path::seen;
use l8engine_engine::raster::Image;
use l8engine_engine::track::camtrack::linalg::{cross, dot, norm, normalize};

const WIDTH: u32 = 720;
const HEIGHT: u32 = 406;
const FOCAL: f64 = 620.0;
const FRAMES: usize = 48;
const RATE: f64 = 24.0;
const MARK: V3 = [0.4, 0.0, -1.5];

type Eye = fn(f64) -> (V3, V3);

struct Filmed {
    eye: Eye,
    floor: bool,
}

fn travelling(time: f64) -> (V3, V3) {
    ([-1.6 + 1.7 * time, 1.7 + 0.25 * (time * 2.5).sin(), 5.0 - 0.8 * time], [0.15 * time, 0.5, -1.0])
}

fn standing(_: f64) -> (V3, V3) {
    ([0.0, 1.7, 5.0], [0.0, 0.5, -1.0])
}

fn turning(time: f64) -> (V3, V3) {
    ([0.0, 1.7, 5.0], [-1.5 + 1.6 * time, 0.6, -1.0])
}

fn axes((eye, target): (V3, V3)) -> M3 {
    let back = normalize(sub(eye, target));
    let right = normalize(cross([0.0, 1.0, 0.0], back));
    mt(&[right, cross(back, right), back])
}

fn noise(x: f64, y: f64, seed: u64) -> f64 {
    let value = |x: i64, y: i64| {
        let mixed = (x as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15) ^ (y as u64).wrapping_mul(0xC2B2_AE3D_27D4_EB4F) ^ seed.wrapping_mul(0x1656_67B1_9E37_79F9);
        let mixed = (mixed ^ (mixed >> 31)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        ((mixed ^ (mixed >> 29)) & 0xFFFF) as f64 / 65_535.0
    };
    let (left, top) = (x.floor(), y.floor());
    let (across, down) = (x - left, y - top);
    let ease = |share: f64| share * share * (3.0 - 2.0 * share);
    let row = |y: i64| value(left as i64, y) * (1.0 - ease(across)) + value(left as i64 + 1, y) * ease(across);
    row(top as i64) * (1.0 - ease(down)) + row(top as i64 + 1) * ease(down)
}

impl Filmed {
    fn shade(&self, eye: V3, ray: V3) -> f32 {
        let planes = [(1, 0.0, 1.0), (2, -5.0, 1.0), (0, -4.0, 1.0)];
        let mut best = (f64::INFINITY, 0.15);
        for (index, (axis, at, _)) in planes.iter().enumerate().skip(usize::from(!self.floor)) {
            let reach = (at - eye[*axis]) / ray[*axis];
            if reach > 0.05 && reach < best.0 {
                let hit = add(eye, scale(ray, reach));
                let (across, down) = (hit[(axis + 1) % 3], hit[(axis + 2) % 3]);
                let seed = index as u64 + 3;
                best = (reach, 0.6 * noise(across * 5.0, down * 5.0, seed) + 0.4 * noise(across * 14.0, down * 14.0, seed + 9));
            }
        }
        best.1 as f32
    }
}

impl Film for Filmed {
    fn size(&self) -> (u32, u32) {
        (WIDTH, HEIGHT)
    }

    fn duration(&self) -> f64 {
        FRAMES as f64 / RATE
    }

    fn frame_rate(&self) -> f64 {
        RATE
    }

    fn frame(&self, time: f64, _: u32, cancel: &Arc<AtomicBool>) -> Result<Arc<Image>, String> {
        if cancel.load(Ordering::Relaxed) {
            return Err(CANCELLED.into());
        }
        let place = (self.eye)(time);
        let turn = axes(place);
        let mut image = Image::new(WIDTH, HEIGHT);
        for y in 0..HEIGHT {
            for x in 0..WIDTH {
                let ray = [(f64::from(x) + 0.5 - f64::from(WIDTH) / 2.0) / FOCAL, -(f64::from(y) + 0.5 - f64::from(HEIGHT) / 2.0) / FOCAL, -1.0];
                let shade = self.shade(place.0, l8engine_engine::track::camtrack::linalg::mv(&turn, ray));
                image.set(x, y, [shade, shade, shade, 1.0]);
            }
        }
        Ok(Arc::new(image))
    }
}

fn solved(film: &Filmed) -> SolvedCamera {
    let cancel = Arc::new(AtomicBool::new(false));
    solve_film(film, 0.0, film.duration(), &Watch { cancel: &cancel, progress: &|_| {} }).unwrap()
}

struct Truth {
    origin: V3,
    turn: M3,
    scale: f64,
}

impl Truth {
    fn of(film: &Filmed) -> Self {
        let (eye, target) = (film.eye)(0.0);
        let forward = normalize(sub(target, eye));
        let origin = add(eye, scale(forward, -eye[1] / forward[1]));
        let back = sub(eye, origin);
        let toward = normalize([back[0], 0.0, back[2]]);
        Self { origin, turn: [cross([0.0, 1.0, 0.0], toward), [0.0, 1.0, 0.0], toward], scale: camera_ground::DISTANCE / norm(back) }
    }

    fn point(&self, point: V3) -> V3 {
        scale(l8engine_engine::track::camtrack::linalg::mv(&self.turn, sub(point, self.origin)), self.scale)
    }
}

#[test]
fn a_known_camera_path_is_found_again_on_its_ground() {
    let film = Filmed { eye: travelling, floor: true };
    let camera = solved(&film);
    assert_eq!(camera.movement, Movement::Travelling);
    assert!(camera.error < 0.5 && camera.solved > 0.99 && camera.points.len() > 80, "{} {} {}", camera.error, camera.solved, camera.points.len());
    assert!(camera.ground.is_some());
    let truth = Truth::of(&film);
    let mut worst: (f64, f64, f64) = (0.0, 0.0, 0.0);
    for frame in 0..FRAMES {
        let time = frame as f64 / RATE;
        let pose = camera.pose_at(time);
        let place = (film.eye)(time);
        worst.0 = worst.0.max(norm(sub(pose.position, truth.point(place.0))));
        let wanted = l8engine_engine::track::camtrack::linalg::mm(&truth.turn, &axes(place));
        for axis in 0..3 {
            let (a, b) = (l8engine_engine::track::camtrack::linalg::col(&wanted, axis), l8engine_engine::track::camtrack::linalg::col(&pose.turn, axis));
            worst.1 = worst.1.max(dot(a, b).clamp(-1.0, 1.0).acos().to_degrees());
        }
        worst.2 = worst.2.max((pose.focal - FOCAL).abs() / FOCAL);
    }
    println!("Weg {:.3} von 10, Drehung {:.2}°, Brennweite {:.2} %, Fehler {:.3} px, {} Punkte", worst.0, worst.1, worst.2 * 100.0, camera.error, camera.points.len());
    assert!(worst.0 < 0.25 && worst.1 < 1.5 && worst.2 < 0.03, "{worst:?}");
}

#[test]
fn ground_points_land_where_the_picture_shows_them() {
    let film = Filmed { eye: travelling, floor: true };
    let camera = solved(&film);
    let track = camera.track(0.0, RATE, FRAMES);
    let truth = Truth::of(&film);
    let ground = track.ground.clone().unwrap();
    assert_eq!((ground.origin, ground.normal), ([0.0; 3], [0.0, 1.0, 0.0]));
    let mut worst = 0.0_f64;
    for frame in (0..FRAMES).step_by(4) {
        let (eye, target) = (film.eye)(frame as f64 / RATE);
        let real = Pose { position: eye, turn: axes((eye, target)), focal: FOCAL };
        for point in [MARK, [-1.0, 0.0, 0.5], [1.2, 0.0, -3.0]] {
            let shown = seen(&real, camera.size, point).unwrap();
            let [x, y, z, w] = track.quaternion[frame];
            let turn: M3 = [
                [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - z * w), 2.0 * (x * z + y * w)],
                [2.0 * (x * y + z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - x * w)],
                [2.0 * (x * z - y * w), 2.0 * (y * z + x * w), 1.0 - 2.0 * (x * x + y * y)],
            ];
            let focal = f64::from(HEIGHT) / 2.0 / (track.fov[frame].to_radians() / 2.0).tan();
            let found = seen(&Pose { position: track.position[frame], turn, focal }, camera.size, truth.point(point)).unwrap();
            worst = worst.max((shown[0] - found[0]).hypot(shown[1] - found[1]));
        }
    }
    println!("Bodenpunkte höchstens {worst:.2} px daneben");
    assert!(worst < 4.0, "{worst}");
    let on_ground = camera.points.iter().filter(|point| point[1].abs() < 0.15).count();
    assert!(on_ground > 20 && camera.points.iter().filter(|point| point[1] < -0.5).count() * 20 < camera.points.len(), "{on_ground}");
}

#[test]
fn still_and_turning_cameras_are_told_apart() {
    let still = solved(&Filmed { eye: standing, floor: true });
    assert_eq!(still.movement, Movement::Still);
    assert_eq!(still.track(0.0, 30.0, 10).position, vec![[0.0, 0.0, camera_ground::DISTANCE]; 10]);
    let turned = solved(&Filmed { eye: turning, floor: true });
    assert_eq!(turned.movement, Movement::Turning);
    assert!(turned.ground.is_none() && turned.error < 0.6, "{}", turned.error);
    let first = turned.pose_at(0.0).position;
    assert!(turned.poses.iter().all(|pose| norm(sub(pose.position, first)) < 1e-6));
}

#[test]
fn stopping_and_short_ranges_are_answered() {
    let film = Filmed { eye: travelling, floor: true };
    let cancel = Arc::new(AtomicBool::new(true));
    assert!(solve_film(&film, 0.0, 2.0, &Watch { cancel: &cancel, progress: &|_| {} }).is_err());
    let cancel = Arc::new(AtomicBool::new(false));
    assert!(solve_film(&film, 0.0, 0.2, &Watch { cancel: &cancel, progress: &|_| {} }).unwrap_err().contains("Zu kurz"));
}

#[test]
fn quaternions_follow_three() {
    let half = std::f64::consts::FRAC_1_SQRT_2;
    let around_y: M3 = [[0.0, 0.0, 1.0], [0.0, 1.0, 0.0], [-1.0, 0.0, 0.0]];
    let found = quaternion(&around_y);
    assert!(found.iter().zip([0.0, half, 0.0, half]).all(|(a, b)| (a - b).abs() < 1e-9), "{found:?}");
    let around_x: M3 = [[1.0, 0.0, 0.0], [0.0, -1.0, 0.0], [0.0, 0.0, -1.0]];
    assert!((quaternion(&around_x)[0].abs() - 1.0).abs() < 1e-9);
}

#[test]
fn a_scene_rendered_by_the_engine_gives_its_camera_back() {
    use crate::studio::lab::Lab;
    use crate::studio::space::level::{Level, around};
    use crate::studio::tools::cuts::Scenery;
    use l8engine_engine::project::{ItemId, LayerId};
    use l8engine_engine::time::Tick;
    use serde_json::json;
    let lab = Lab::new();
    let (width, height, seconds) = (960_u32, 540_u32, 2.0);
    let mut picture = image::RgbImage::new(1_400, 1_400);
    for (x, y, pixel) in picture.enumerate_pixels_mut() {
        let shade = 0.55 * noise(f64::from(x) / 60.0, f64::from(y) / 60.0, 5) + 0.45 * noise(f64::from(x) / 22.0, f64::from(y) / 22.0, 8);
        *pixel = image::Rgb([(shade * 255.0) as u8; 3]);
    }
    let path = lab.videos.path().join("Muster.jpg");
    picture.save(&path).unwrap();
    let pattern = lab.call("file.import", json!({"paths": [path]}))["items"][0].clone();
    let comp = lab.comp("Raum", width, height, seconds);
    let put = |rotation: serde_json::Value, position: serde_json::Value, scale: f64| {
        let layer = lab.call("layer.addItem", json!({"item": pattern, "time": 0}))["layer"].as_u64().unwrap();
        lab.call("layer.setSwitch", json!({"layers": [layer], "switch": "threeD", "value": true}));
        for (path, value) in [("orientation", rotation), ("position", position), ("scale", json!([scale, scale, 100]))] {
            lab.call("prop.set", json!({"layer": layer, "path": format!("transform/{path}"), "value": value}));
        }
        layer
    };
    put(json!([0, 0, 0]), json!([480, 100, 1100]), 200.0);
    let floor = put(json!([90, 0, 0]), json!([480, 540, 200]), 200.0);
    let camera = lab.call("layer.newCamera", json!({"type": "oneNode"}))["layer"].as_u64().unwrap();
    for (time, position, [tilt, pan]) in [(0.0, [180.0, -350.0, -1250.0], [-28.0, 0.0]), (seconds, [760.0, -430.0, -950.0], [-31.0, -9.0])] {
        for (path, value) in [("position", json!(position)), ("rotationX", json!(tilt)), ("rotationY", json!(pan))] {
            lab.call("prop.addKey", json!({"layer": camera, "path": format!("transform/{path}"), "value": value, "time": time}));
        }
    }
    let clip = lab.videos.path().join("Fahrt.mp4");
    lab.call("renderQueue.export", json!({"outputs": [{"format": "h264", "output": clip}], "wait": true}));
    let item = lab.call("file.import", json!({"paths": [clip]}))["items"][0].clone();
    let started = std::time::Instant::now();
    let make = lab.engine.with(move |backend| solved_track(backend.session().unwrap(), &item, 0.0, 30.0, 60)).unwrap().recv().unwrap().unwrap();
    let track = make(&Arc::new(AtomicBool::new(false))).unwrap();
    println!("gelöst in {} ms, Blickwinkel {:.2}° statt 22.90°, Höhe {:.2} statt 4.69", started.elapsed().as_millis(), track.fov[0], track.position[0][1]);
    assert!(track.ground.is_some() && track.fov.len() == 60 && track.quaternion.len() == 60);
    let scenery = lab.engine.with(|backend| Scenery::of(backend.session().unwrap())).unwrap().recv().unwrap();
    let project = scenery.project.clone();
    let inner = project.comp(ItemId(comp)).unwrap();
    let plate = inner.layer(LayerId(floor)).unwrap();
    let shown = |frame: usize, spot: Spot| {
        let level = Level::root(&scenery, ItemId(comp), inner, Tick::from_seconds_f64(frame as f64 / 30.0));
        let [left, top, ..] = around(&level.mapped(plate, [spot[0], spot[1], spot[0], spot[1]])).unwrap();
        [left, top]
    };
    let size = [f64::from(width), f64::from(height)];
    let pose = |frame: usize| {
        let [x, y, z, w] = track.quaternion[frame];
        let turn: M3 = [
            [1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y - z * w), 2.0 * (x * z + y * w)],
            [2.0 * (x * y + z * w), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z - x * w)],
            [2.0 * (x * z - y * w), 2.0 * (y * z + x * w), 1.0 - 2.0 * (x * x + y * y)],
        ];
        Pose { position: track.position[frame], turn, focal: size[1] / 2.0 / (track.fov[frame].to_radians() / 2.0).tan() }
    };
    let on_floor = |spot: Spot| {
        let pose = pose(0);
        let ray = l8engine_engine::track::camtrack::linalg::mv(&pose.turn, [(spot[0] - size[0] / 2.0) / pose.focal, (size[1] / 2.0 - spot[1]) / pose.focal, -1.0]);
        add(pose.position, scale(ray, -pose.position[1] / ray[1]))
    };
    let mut worst = 0.0_f64;
    for spot in [[600.0, 700.0], [700.0, 900.0], [820.0, 760.0]] {
        let fixed = on_floor(shown(0, spot));
        for frame in (0..60).step_by(6) {
            let (real, found) = (shown(frame, spot), seen(&pose(frame), size, fixed).unwrap());
            worst = worst.max((real[0] - found[0]).hypot(real[1] - found[1]));
        }
    }
    println!("Ein fester Punkt auf dem Boden rutscht höchstens {worst:.2} px");
    assert!(worst < 4.0, "{worst}");
}
