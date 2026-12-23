use super::highlight::centre_of;
use super::keys::{BACK, Curve, OUT, key};
use super::sound::{Sound, Tempo, word_times};
use super::stage::{Area, Lettering, Stage};
use super::values::Values;
use super::words::{Pace, split, tidy, width_of};

const LARGEST: f64 = 250.0;
const SMALLEST: f64 = 24.0;
const HEIGHT: f64 = 0.36;
const MOST: usize = 600;

fn fitted(style: &Lettering, word: &str, area: [f64; 2]) -> f64 {
    let width = width_of(style, word, style.size).max(1.0);
    (style.size * area[0] / width).min(style.size).min(area[1])
}

fn accented(choice: &str, index: usize, count: usize) -> bool {
    match choice {
        "alternate" => index % 2 == 1,
        "last" => index + 1 == count,
        _ => false,
    }
}

pub fn build(stage: &mut Stage, values: &Values, sound: &Sound) -> Result<f64, String> {
    stage.backdrop(values);
    let text = tidy(values.text("text"));
    let words: Vec<String> = split(&text)
        .into_iter()
        .filter_map(|range| text.get(range))
        .map(|word| if values.on("caps") { word.to_uppercase() } else { word.to_string() })
        .collect();
    if words.len() > MOST {
        return Err(format!("Das sind {} Wörter. Mehr als {MOST} einzelne Wörter gehen nicht in ein Add-on.", words.len()));
    }
    let tempo = Tempo { start: values.number("speed"), end: values.number("speed"), pace: Pace::Steady, lead: false };
    let times = word_times(sound, &tempo, &words, stage.rate);
    let end = times.last().copied().unwrap_or(0.0) + values.number("hold");
    let style = stage.lettering(values, stage.px(LARGEST));
    let area = [stage.safe.width, (stage.safe.height * 0.5).max(stage.px(SMALLEST))];
    let count = words.len();
    for (index, word) in words.iter().enumerate() {
        let from = if index == 0 { 0.0 } else { times.get(index).copied().unwrap_or(0.0) };
        let to = if index + 1 == count { end } else { times.get(index + 1).copied().unwrap_or(end) };
        let size = fitted(&style, word, area);
        let centre = centre_of(stage, values.text("place"), size * 1.4);
        let color = if accented(values.text("accent"), index, count) { values.color("color") } else { style.color };
        if stage.backing(values) == "panel" {
            let width = width_of(&style, word, size);
            let area = Area::new(centre[0] - width / 2.0, centre[1] - size * 0.6, width, size * 1.2).grown(size * 0.28, 0.0);
            let block = stage.block("Fläche", area, stage.px(34.0), super::stage::readable_on(color));
            let handle = stage.shape(&format!("Fläche {}", index + 1), vec![block]);
            stage.set(handle, "transform/opacity", &[72.0]);
            stage.show(handle, from, to);
        }
        let handle = stage.text(word, Lettering { size, color, ..style }.doc(word), [centre[0], centre[1] + size * HEIGHT]);
        stage.pivot(handle, centre);
        if stage.backing(values) == "shadow" {
            stage.shadow(handle, 55.0);
        }
        let landed = from + (0.24f64).min((to - from) * 0.6);
        match values.text("style") {
            "pop" => stage.keys(
                handle,
                "transform/scale",
                &[key(from, &[62.0, 62.0], BACK), key(landed, &[100.0, 100.0], Curve::Linear), key(to, &[104.0, 104.0], Curve::Linear)],
            ),
            "slam" => {
                stage.keys(handle, "transform/scale", &[key(from, &[190.0, 190.0], OUT), key(landed, &[100.0, 100.0], Curve::Linear)]);
                stage.fade_in(handle, from, (landed - from) * 0.6);
                stage.blur_motion(handle);
            }
            _ => {}
        }
        stage.show(handle, from, to);
    }
    Ok(end)
}
