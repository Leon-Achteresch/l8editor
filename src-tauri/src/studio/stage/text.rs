use super::job::Problem;
use super::types::StageObject;
use crate::studio::tools::input::seconds;

const MOST_LINES: usize = 25;
const FEWEST_LINES: usize = 5;
const LINES_IN_ALL: usize = 60;
const MOST_TEXT_CHARS: usize = 40;
const HIDDEN: f64 = 0.01;
const CUT_OFF: f64 = 1.0;

pub fn failure(problem: &Problem, code: &str, log: &[String]) -> String {
    let place = problem.line.and_then(|line| Some((line, code.lines().nth((line as usize).checked_sub(1)?)?.trim())));
    let head = match place {
        Some((line, text)) => format!("Fehler im Szenencode, Zeile {line}: {}\n{line} | {text}\nBerichtige die Stelle mit edits.", problem.message),
        None => format!("Die Szene ist fehlgeschlagen: {}", problem.message),
    };
    format!("{head}{}", printed(log))
}

pub fn printed(log: &[String]) -> String {
    if log.is_empty() { String::new() } else { format!("\nAusgaben der Szene:\n{}", log.join("\n")) }
}

pub fn hinted(hints: &[String]) -> String {
    hints.iter().map(|hint| format!("\nHINWEIS: {hint}")).collect()
}

fn round(value: f64) -> String {
    let text = format!("{value:.1}");
    text.strip_suffix(".0").map(str::to_string).unwrap_or(text).replace("-0", if value.abs() < 0.05 { "0" } else { "-0" })
}

fn line(object: &StageObject, (width, height): (f64, f64)) -> String {
    let [x, y, across, down] = object.area;
    let share = |value: f64, whole: f64| (value / whole * 100.0).round();
    let mut parts = vec![format!(
        "x {}–{} % y {}–{} % ({}×{} px ab {},{})",
        share(x, width), share(x + across, width), share(y, height), share(y + down, height), across.round(), down.round(), x.round(), y.round()
    )];
    if object.distance > 0.0 {
        parts.push(format!("Raum {}/{}/{}", round(object.world[0]), round(object.world[1]), round(object.world[2])));
        parts.push(format!("Abstand {}", round(object.distance)));
    }
    if object.visible < 0.995 {
        parts.push(format!("sichtbar {} %", (object.visible.clamp(0.0, 1.0) * 100.0).round()));
    }
    if x < -CUT_OFF || y < -CUT_OFF || x + across > width + CUT_OFF || y + down > height + CUT_OFF {
        parts.push("angeschnitten".into());
    }
    let text = object.text.as_deref().map(str::trim).filter(|text| !text.is_empty() && *text != object.name);
    let text = text.map(|text| format!(" „{}“", text.chars().take(MOST_TEXT_CHARS).collect::<String>().replace('\n', " / "))).unwrap_or_default();
    format!("- {} [{}]{text}: {}", object.name, object.kind, parts.join(", "))
}

pub fn table<'a>(size: (u32, u32), pictures: &[(f64, &'a Vec<StageObject>)]) -> String {
    if pictures.iter().all(|(_, objects)| objects.is_empty()) {
        return String::new();
    }
    let most = (LINES_IN_ALL / pictures.len().max(1)).clamp(FEWEST_LINES, MOST_LINES);
    let whole = (f64::from(size.0.max(1)), f64::from(size.1.max(1)));
    let mut out = "\nWas wo steht, vorn nach hinten:".to_string();
    for (time, objects) in pictures {
        let mut shown: Vec<&StageObject> = objects.iter().filter(|object| object.visible > HIDDEN).collect();
        shown.sort_by(|a, b| a.distance.total_cmp(&b.distance));
        let hidden = objects.len() - shown.len();
        let (more, listed) = (shown.len().saturating_sub(most), shown.iter().take(most).map(|object| line(object, whole)));
        out.push_str(&format!("\nBei {} s:\n{}", seconds(*time), listed.collect::<Vec<_>>().join("\n")));
        if more > 0 {
            out.push_str(&format!("\n- … {more} weitere"));
        }
        if hidden > 0 {
            out.push_str(&format!("\n- {hidden} nicht zu sehen"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn object(name: &str, area: [f64; 4], distance: f64, visible: f64) -> StageObject {
        StageObject { name: name.into(), kind: "text".into(), area, world: [0.0, -0.01, -3.25], size: [1.0; 3], distance, visible, text: Some("Frisch\ngebrüht".into()) }
    }

    #[test]
    fn an_error_shows_the_line_the_ai_wrote() {
        let problem = Problem { message: "title is not defined".into(), line: Some(2) };
        let told = failure(&problem, "const a = 1;\n  title.position.x = 2;", &["Zustand 3".into()]);
        assert_eq!(told, "Fehler im Szenencode, Zeile 2: title is not defined\n2 | title.position.x = 2;\nBerichtige die Stelle mit edits.\nAusgaben der Szene:\nZustand 3");
        assert!(failure(&Problem { message: "aus".into(), line: Some(99) }, "a", &[]).starts_with("Die Szene ist fehlgeschlagen: aus"));
    }

    #[test]
    fn the_table_is_ordered_and_stays_short() {
        let objects = vec![object("Hinten", [-20.0, 0.0, 500.0, 540.0], 9.0, 0.4), object("Vorn", [480.0, 270.0, 960.0, 540.0], 4.04, 1.0), object("Weg", [0.0; 4], 1.0, 0.0)];
        let told = table((1_920, 1_080), &[(1.5, &objects)]);
        let lines: Vec<&str> = told.trim().lines().collect();
        assert_eq!(lines[1], "Bei 1.5 s:");
        assert_eq!(lines[2], "- Vorn [text] „Frisch / gebrüht“: x 25–75 % y 25–75 % (960×540 px ab 480,270), Raum 0/0/-3.2, Abstand 4");
        assert!(lines[3].starts_with("- Hinten") && lines[3].ends_with("sichtbar 40 %, angeschnitten"), "{}", lines[3]);
        assert_eq!(lines[4], "- 1 nicht zu sehen");
        let many: Vec<StageObject> = (0..60).map(|index| object(&format!("Punkt {index}"), [0.0, 0.0, 10.0, 10.0], f64::from(index), 1.0)).collect();
        assert_eq!(table((1_920, 1_080), &[(0.0, &many)]).trim().lines().count(), 2 + MOST_LINES + 1);
        let pictures: Vec<(f64, &Vec<StageObject>)> = (0..12).map(|time| (f64::from(time), &many)).collect();
        assert!(table((1_920, 1_080), &pictures).len() < 9_000);
        assert_eq!(table((10, 10), &[(0.0, &Vec::new())]), "");
    }
}
