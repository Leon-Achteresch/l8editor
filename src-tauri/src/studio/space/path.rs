use super::camera::{Movement, Pose, SolvedCamera};
use super::level::Spot;
use crate::studio::tools::input::seconds;
use l8engine_engine::track::camtrack::linalg::{V3, col, dot, mtv, norm, normalize, scale, sub};

const NEAREST: f64 = 0.3;
const MOST_STOPS: usize = 7;
const MOST_POINTS: usize = 6;
const COLUMNS: usize = 3;
const ROWS: usize = 2;
const ON_GROUND: f64 = 0.12;
const REACH: i32 = 14;
const TOLD_MOVE: f64 = 0.05;
const TOLD_TURN: f64 = 0.5;
const SHARP: f64 = 0.7;
const USABLE: f64 = 1.6;
const ENOUGH_POINTS: usize = 40;

pub struct Anchor {
    pub number: usize,
    pub position: V3,
    pub spot: Spot,
}

pub fn seen(pose: &Pose, size: [f64; 2], point: V3) -> Option<Spot> {
    let [x, y, z] = mtv(&pose.turn, sub(point, pose.position));
    (-z > NEAREST).then(|| [size[0] / 2.0 + pose.focal * x / -z, size[1] / 2.0 - pose.focal * y / -z])
}

fn view(pose: &Pose) -> (f64, f64) {
    let forward = scale(col(&pose.turn, 2), -1.0);
    (forward[0].atan2(-forward[2]).to_degrees(), forward[1].clamp(-1.0, 1.0).asin().to_degrees())
}

pub fn ground(camera: &SolvedCamera, time: f64) -> Vec<[Spot; 2]> {
    if camera.ground.is_none() {
        return Vec::new();
    }
    let pose = camera.pose_at(time);
    let line = |a: V3, b: V3| Some([seen(&pose, camera.size, a)?, seen(&pose, camera.size, b)?]);
    let steps = || (-REACH..=REACH).step_by(2).flat_map(|across| (-REACH..REACH).map(move |along| (f64::from(across), f64::from(along))));
    steps().flat_map(|(across, along)| [line([across, 0.0, along], [across, 0.0, along + 1.0]), line([along, 0.0, across], [along + 1.0, 0.0, across])]).flatten().collect()
}

pub fn anchors(camera: &SolvedCamera, time: f64) -> Vec<Anchor> {
    let pose = camera.pose_at(time);
    let [width, height] = camera.size;
    let spots: Vec<(V3, Spot)> = camera.points.iter().filter_map(|point| Some((*point, seen(&pose, camera.size, *point)?))).filter(|(_, [x, y])| (0.0..width).contains(x) && (0.0..height).contains(y)).collect();
    let cells = (0..COLUMNS * ROWS).filter_map(|cell| {
        let middle = [((cell % COLUMNS) as f64 + 0.5) * width / COLUMNS as f64, ((cell / COLUMNS) as f64 + 0.5) * height / ROWS as f64];
        let away = |spot: &Spot| ((spot[0] - middle[0]) / width * COLUMNS as f64).abs().max(((spot[1] - middle[1]) / height * ROWS as f64).abs());
        spots.iter().filter(|(_, spot)| away(spot) <= 0.5).min_by(|a, b| away(&a.1).total_cmp(&away(&b.1)))
    });
    cells.take(MOST_POINTS).enumerate().map(|(index, (position, spot))| Anchor { number: index + 1, position: *position, spot: *spot }).collect()
}

fn quality(camera: &SolvedCamera) -> &'static str {
    let few = camera.movement == Movement::Travelling && camera.points.len() < ENOUGH_POINTS;
    if camera.error <= SHARP && camera.solved > 0.95 && !few {
        "gut"
    } else if camera.error <= USABLE && camera.solved > 0.8 {
        "brauchbar"
    } else {
        "unsicher, das Objekt kann rutschen"
    }
}

fn way(from: &Pose, to: &Pose) -> String {
    let step = sub(to.position, from.position);
    let flat = |axis: V3| { let flat = [axis[0], 0.0, axis[2]]; if norm(flat) > 1e-6 { normalize(flat) } else { [0.0; 3] } };
    let (right, forward) = (flat(col(&from.turn, 0)), flat(scale(col(&from.turn, 2), -1.0)));
    let (first, last) = (view(from), view(to));
    let turn = (last.0 - first.0 + 540.0).rem_euclid(360.0) - 180.0;
    let words = [
        (dot(step, right), TOLD_MOVE, "nach rechts", "nach links", ""),
        (step[1], TOLD_MOVE, "nach oben", "nach unten", ""),
        (dot(step, forward), TOLD_MOVE, "vorwärts", "rückwärts", ""),
        (turn, TOLD_TURN, "Schwenk nach rechts", "Schwenk nach links", "°"),
        (last.1 - first.1, TOLD_TURN, "Neigung nach oben", "Neigung nach unten", "°"),
    ];
    let told: Vec<String> = words.iter().filter(|(value, least, ..)| value.abs() >= *least).map(|(value, _, more, less, unit)| format!("{:.1}{unit} {}", value.abs(), if *value > 0.0 { more } else { less })).collect();
    if told.is_empty() { "endet, wo sie beginnt".into() } else { told.join(", ") }
}

fn number(value: f64) -> String {
    let text = format!("{value:.2}");
    if text == "-0.00" { "0.00".into() } else { text }
}

fn spot_of(point: V3) -> String {
    point.map(number).join(", ")
}

fn stops(camera: &SolvedCamera) -> Vec<f64> {
    (0..MOST_STOPS).map(|index| camera.from + (camera.to() - camera.from) * index as f64 / (MOST_STOPS - 1) as f64).collect()
}

pub fn told(name: &str, camera: &SolvedCamera, anchors: &[Anchor], at: f64) -> String {
    let (first, last) = (camera.pose_at(camera.from), camera.pose_at(camera.to()));
    let span = format!("{}–{} s", seconds(camera.from), seconds(camera.to()));
    if camera.movement == Movement::Still {
        return format!("Kamera von „{name}“, {span}: steht still. Tiefe und Boden sind daraus nicht messbar, der Blickwinkel {:.0}° ist angenommen. Objekte lassen sich trotzdem fest ins Bild stellen.", first.fov(camera.size));
    }
    let measured = if camera.points.is_empty() { String::new() } else { format!("{} feste Punkte, ", camera.points.len()) };
    let mut lines = vec![format!("Kamera von „{name}“, {span}: {measured}Fehler {:.2} px bei {:.0} px Bildbreite, {}.", camera.error, camera.size[0], quality(camera))];
    let ground = if camera.ground.is_some() { "Der Boden ist y = 0, der Ursprung liegt auf dem Boden, wo die Kamera zuerst hinsieht." } else { "Kein Boden gefunden, der Ursprung liegt in der Bildmitte des ersten Bildes." };
    lines.push(format!("Raum wie in code_scene: x rechts, y oben, z zur Kamera, Startabstand 10. {ground}"));
    if camera.movement == Movement::Turning {
        lines.push("Nur Schwenk vom festen Standpunkt: Richtungen stimmen, Entfernungen sind nicht messbar.".into());
    }
    lines.push(format!("Weg: {}. Blickwinkel senkrecht {:.0}°{}.", way(&first, &last), first.fov(camera.size), if (last.fov(camera.size) - first.fov(camera.size)).abs() > 1.0 { format!(" bis {:.0}°", last.fov(camera.size)) } else { String::new() }));
    lines.push("Zeit: Ort x, y, z; Blick zur Seite, nach oben".into());
    lines.extend(stops(camera).into_iter().map(|time| {
        let pose = camera.pose_at(time);
        let (yaw, pitch) = view(&pose);
        format!("{} s: {}; {yaw:.1}°, {pitch:.1}°", seconds(time), spot_of(pose.position))
    }));
    if !anchors.is_empty() {
        lines.push(format!("Feste Punkte bei {} s, im Bild nummeriert:", seconds(at)));
        lines.extend(anchors.iter().map(|anchor| {
            let on_ground = if camera.ground.is_some() && anchor.position[1].abs() < ON_GROUND { ", auf dem Boden" } else { "" };
            format!("{} Bild {:.0} %, {:.0} %: Raum {}{on_ground}", anchor.number, anchor.spot[0] / camera.size[0] * 100.0, anchor.spot[1] / camera.size[1] * 100.0, spot_of(anchor.position))
        }));
    }
    lines.join("\n")
}
