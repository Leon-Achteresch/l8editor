use super::input::{comp, flag, list, number, text};
use crate::ai::agent::ToolOutput;
use crate::studio::host::StudioHost;
use l8engine_automation::Backend;
use l8engine_engine::project::{Layer, LayerId};
use l8engine_engine::render::{EvalCtx, content_bounds};
use serde_json::{Value, json};

const MAX_SVG_CHARS: usize = 300_000;
const MAX_SHAPES: usize = 4_000;
const DEFAULT_NAME: &str = "Grafik";
const TOO_LONG: &str = "Das SVG ist zu groß. Höchstens 300 000 Zeichen und 4000 Elemente, sonst vereinfachen.";
const NO_LAYER: &str = "Die Grafik ließ sich nicht einfügen.";
const FORBIDDEN: [&str; 8] = ["<script", "<foreignobject", "<iframe", "<image", "javascript:", "@import", "<!entity", "<!doctype"];

fn check(svg: &str) -> Result<(), String> {
    if svg.len() > MAX_SVG_CHARS || svg.matches('<').count() > MAX_SHAPES {
        return Err(TOO_LONG.into());
    }
    let lower = svg.to_lowercase();
    if let Some(found) = FORBIDDEN.iter().find(|part| lower.contains(*part)) {
        return Err(format!("{} ist im SVG nicht erlaubt. Nur Formen: path, rect, circle, ellipse, line, polygon, g, Verläufe.", found.trim_start_matches('<')));
    }
    let outside = |quote: char| lower.split("href=").skip(1).filter_map(|rest| rest.strip_prefix(quote)).any(|target| !target.starts_with('#'));
    if outside('"') || outside('\'') {
        return Err("Verweise nach außen sind im SVG nicht erlaubt.".into());
    }
    if lower.contains("<text") {
        return Err("Schrift gehört in Textebenen (layer.newText), nicht ins SVG.".into());
    }
    Ok(())
}

fn size(backend: &mut Backend, comp_id: &Value, layer: u64) -> Option<([f64; 4], f64)> {
    let session = backend.session()?;
    let (id, comp) = comp(session, &json!({"comp": comp_id})).ok()?;
    let found: &Layer = comp.layer(LayerId(layer))?;
    let context = EvalCtx { footage: Some(session.footage.as_ref()), expr: session.expr.as_deref(), ..EvalCtx::new(&session.project, id, comp, found.in_point) };
    let bounds = content_bounds(&context, found)?;
    let scale = found.props.prop("transform/scale")?.value.as_vec2()[0];
    Some((bounds, scale))
}

fn insert(backend: &mut Backend, input: &Value) -> Result<String, String> {
    let svg = text(input, "svg").ok_or("svg fehlt.")?;
    check(svg)?;
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let (id, stage) = comp(session, input)?;
    let (middle, duration) = ([f64::from(stage.width) / 2.0, f64::from(stage.height) / 2.0], stage.duration.seconds());
    let mut run = |command: &str, params: Value| backend.exec(command, params).map_err(|error| error.to_string());
    let made = run("edit.pasteSvg", json!({"comp": id.0, "svg": svg, "name": text(input, "name").unwrap_or(DEFAULT_NAME)}))?;
    let layer = made["layer"].as_u64().ok_or(NO_LAYER)?;
    let (bounds, own) = size(backend, &json!(id.0), layer).ok_or(NO_LAYER)?;
    let (width, height) = ((bounds[2] - bounds[0]).max(0.01), (bounds[3] - bounds[1]).max(0.01));
    let factor = number(input, "width").map_or(own / 100.0, |wanted| wanted.max(1.0) / width);
    let place = [number(input, "x").unwrap_or(middle[0]), number(input, "y").unwrap_or(middle[1])];
    let mut steps = vec![
        json!({"command": "prop.set", "params": {"comp": id.0, "layer": layer, "path": "transform/anchor", "value": [(bounds[0] + bounds[2]) / 2.0, (bounds[1] + bounds[3]) / 2.0]}}),
        json!({"command": "prop.set", "params": {"comp": id.0, "layer": layer, "path": "transform/position", "value": place}}),
        json!({"command": "prop.set", "params": {"comp": id.0, "layer": layer, "path": "transform/scale", "value": [factor * 100.0, factor * 100.0]}}),
    ];
    let (start, end) = (number(input, "start").unwrap_or(0.0).max(0.0), number(input, "end").unwrap_or(duration).min(duration));
    if end <= start {
        return Err(format!("end muss nach start liegen und höchstens {duration} s sein."));
    }
    steps.push(json!({"command": "layer.timing", "params": {"comp": id.0, "layers": [layer], "in": start, "out": end}}));
    if flag(input, "behind") == Some(true) {
        steps.push(json!({"command": "layer.arrange", "params": {"comp": id.0, "layers": [layer], "to": "back"}}));
    }
    backend.exec("engine.batch", json!({"steps": steps, "label": "Grafik"})).map_err(|error| error.to_string())?;
    let skipped: Vec<&str> = list(&made, "skipped").iter().filter_map(Value::as_str).collect();
    let note = if skipped.is_empty() { String::new() } else { format!(" Nicht übernommen: {}.", skipped.join(", ")) };
    Ok(format!("Ebene {layer}, {}×{} px, Mitte {}, {}.{note}", (width * factor).round(), (height * factor).round(), place[0].round(), place[1].round()))
}

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let input = input.clone();
    host.change(move |backend| {
        let before = backend.session().map(|session| session.project.clone());
        insert(backend, &input).inspect_err(|_| undo_partial(backend, before.as_ref()))
    })
    .await
    .map(ToolOutput::from)
}

fn undo_partial(backend: &mut Backend, before: Option<&std::sync::Arc<l8engine_engine::project::Project>>) {
    let changed = backend.session().is_some_and(|session| before.is_some_and(|before| !std::sync::Arc::ptr_eq(before, &session.project)));
    if changed {
        let _ = backend.exec("edit.undo", json!({}));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::studio::lab::Lab;

    const LEAF: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50" fill="#c4572e"/></svg>"##;

    #[test]
    fn a_drawing_lands_where_it_was_asked_for() {
        let lab = Lab::new();
        lab.comp("Blatt", 1080, 1920, 4.0);
        let made = lab.tool("add_graphic", json!({"svg": LEAF, "x": 300, "y": 400, "width": 500, "start": 1, "end": 3, "name": "Karte"})).unwrap();
        assert!(made.text.contains("500×250 px, Mitte 300, 400"), "{}", made.text);
        let info = lab.call("comp.info", json!({}));
        assert_eq!((info["layers"][0]["in"].as_f64(), info["layers"][0]["out"].as_f64()), (Some(1.0), Some(3.0)));
        let seen = lab.pixel(2.0, 300, 400);
        assert!(seen[0] > 150 && seen[2] < 90, "{seen:?}");
        assert!(lab.pixel(2.0, 300, 600)[0] < 60);
        assert_eq!(lab.undo_steps(), 1);
    }

    #[test]
    fn unsafe_and_broken_drawings_are_refused_without_a_trace() {
        let lab = Lab::new();
        lab.comp("Blatt", 640, 360, 2.0);
        let with = |inner: &str| format!(r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">{inner}</svg>"#);
        for inner in ["<script>alert(1)</script>", "<image href=\"file:///C:/a.png\"/>", "<use xlink:href=\"https://example.com/a.svg#b\"/>", "<foreignObject/>", "<style>@import url(x)</style><rect/>", "<text>Hallo</text>", ""] {
            assert!(lab.tool("add_graphic", json!({"svg": with(inner)})).is_err(), "{inner}");
        }
        assert!(lab.tool("add_graphic", json!({"svg": "kein svg"})).is_err());
        assert_eq!(lab.tool("add_graphic", json!({"svg": "x".repeat(MAX_SVG_CHARS + 1)})).unwrap_err(), TOO_LONG);
        assert!(lab.tool("add_graphic", json!({"svg": LEAF, "start": 5})).is_err());
        assert_eq!(lab.call("comp.info", json!({}))["layers"].as_array().unwrap().len(), 0);
    }
}
