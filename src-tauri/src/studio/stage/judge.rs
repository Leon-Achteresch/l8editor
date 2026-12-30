use super::types::StageObject;
use crate::studio::tools::input::{safe_area, seconds};

const ACROSS: usize = 32;
const DOWN: usize = 18;
const CHANNELS: usize = 4;
const MOVED: f32 = 1.5;
const DARK: f32 = 10.0;
const CLEAR: f32 = 1.0;
const SEEN: f64 = 0.5;
const SPARE: f64 = 0.01;
const MOST_TEXTS: usize = 3;
const MOST_TIMES: usize = 6;

type Grid = Vec<[f32; CHANNELS]>;

#[derive(Default)]
pub struct Judge {
    last: Option<Grid>,
    moved: bool,
    pictures: usize,
    dark: Vec<f64>,
    clear: Vec<f64>,
}

fn grid(width: usize, height: usize, pixels: &[u8]) -> Grid {
    let step = (width.min(height) / (DOWN * 8)).max(1);
    let mut sums = vec![([0_u64; CHANNELS], 0_u64); ACROSS * DOWN];
    for y in (0..height).step_by(step) {
        let row = &pixels[y * width * CHANNELS..(y + 1) * width * CHANNELS];
        for x in (0..width).step_by(step) {
            let (sum, count) = &mut sums[y * DOWN / height * ACROSS + x * ACROSS / width];
            for (sum, value) in sum.iter_mut().zip(&row[x * CHANNELS..]) {
                *sum += u64::from(*value);
            }
            *count += 1;
        }
    }
    sums.into_iter().filter(|(_, count)| *count > 0).map(|(sum, count)| sum.map(|sum| sum as f32 / count as f32)).collect()
}

fn brightest(grid: &Grid) -> f32 {
    grid.iter().map(|[red, green, blue, alpha]| (0.2126 * red + 0.7152 * green + 0.0722 * blue) * alpha / 255.0).fold(0.0, f32::max)
}

impl Judge {
    pub fn see(&mut self, time: f64, (width, height): (u32, u32), pixels: &[u8]) {
        let now = grid(width as usize, height as usize, pixels);
        let differs = |last: &Grid| last.iter().zip(&now).any(|(a, b)| a.iter().zip(b).any(|(a, b)| (a - b).abs() > MOVED));
        self.moved |= self.last.as_ref().is_some_and(differs);
        self.pictures += 1;
        let opaque = now.iter().map(|cell| cell[3]).fold(0.0, f32::max);
        if opaque <= CLEAR {
            self.clear.push(time);
        } else if brightest(&now) < DARK && now.iter().all(|cell| cell[3] > 254.0) {
            self.dark.push(time);
        }
        self.last = Some(now);
    }

    pub fn hints(&self) -> Vec<String> {
        let mut hints = Vec::new();
        let mut told = |times: &[f64], all: &str, some: &str| match times.len() {
            0 => {}
            count if count == self.pictures => hints.push(all.to_string()),
            _ => {
                let named: Vec<String> = times.iter().take(MOST_TIMES).map(|time| seconds(*time)).collect();
                let rest = if times.len() > MOST_TIMES { " …" } else { "" };
                hints.push(format!("{some} bei {}{rest} s.", named.join(", ")));
            }
        };
        told(&self.clear, "In keinem Bild ist etwas zu sehen. Prüfe, ob die Objekte mit stage.add in der Szene liegen und die Kamera auf sie schaut.", "Nichts zu sehen");
        told(&self.dark, "Alle Bilder sind fast schwarz. Prüfe Licht, Umgebung (stage.look) und Kamera.", "Fast schwarz");
        if !self.moved && self.pictures > 1 {
            hints.push("Alle Bilder sind gleich: Nichts bewegt sich. Prüfe, ob die zurückgegebene Funktion t benutzt.".into());
        }
        hints
    }
}

pub fn text_hints<'a>(size: (u32, u32), pictures: impl Iterator<Item = (f64, &'a Vec<StageObject>)>) -> Vec<String> {
    let (width, height) = (f64::from(size.0), f64::from(size.1));
    let [left, top, right, bottom] = safe_area(width, height);
    let (slack_x, slack_y) = (width * SPARE, height * SPARE);
    let mut hints: Vec<(String, String)> = Vec::new();
    for (time, objects) in pictures {
        for object in objects.iter().filter(|object| object.visible > SEEN) {
            let Some(text) = object.text.as_deref().map(str::trim).filter(|text| !text.is_empty()) else { continue };
            let [x, y, across, down] = object.area;
            let outside = x < left - slack_x || y < top - slack_y || x + across > right + slack_x || y + down > bottom + slack_y;
            if outside && hints.len() < MOST_TEXTS && !hints.iter().any(|(known, _)| known == text) {
                hints.push((text.to_string(), format!("Schrift „{text}“ reicht bei {} s aus dem sicheren Bereich. Ist das Absicht?", seconds(time))));
            }
        }
    }
    hints.into_iter().map(|(_, hint)| hint).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SIZE: (u32, u32) = (320, 180);

    fn flat(color: [u8; 4]) -> Vec<u8> {
        color.repeat((SIZE.0 * SIZE.1) as usize)
    }

    fn judged(pictures: &[Vec<u8>]) -> String {
        let mut judge = Judge::default();
        pictures.iter().enumerate().for_each(|(index, pixels)| judge.see(index as f64, SIZE, pixels));
        judge.hints().join("\n")
    }

    #[test]
    fn grain_is_no_movement_but_a_small_square_is() {
        let noisy = |seed: u32| {
            let mut state = seed;
            flat([120, 90, 60, 255]).into_iter().enumerate().map(|(at, value)| {
                state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                if at % 4 == 3 { value } else { value + (state >> 29) as u8 }
            }).collect::<Vec<u8>>()
        };
        assert!(judged(&[noisy(1), noisy(2), noisy(3)]).contains("Alle Bilder sind gleich"));
        let mut square = noisy(2);
        for y in 50..70 {
            for x in 50..70 {
                square[(y * SIZE.0 as usize + x) * 4] = 255;
            }
        }
        assert_eq!(judged(&[noisy(1), square]), "");
        assert_eq!(judged(&[noisy(1)]), "", "one picture says nothing about movement");
    }

    #[test]
    fn dark_and_empty_pictures_are_named() {
        let (black, clear, bright) = (flat([4, 4, 5, 255]), flat([0; 4]), flat([200, 200, 200, 255]));
        assert!(judged(&[black.clone(), black.clone()]).contains("Alle Bilder sind fast schwarz"));
        assert!(judged(&[black, bright.clone()]).contains("Fast schwarz bei 0 s."));
        assert!(judged(&[clear.clone(), clear.clone()]).contains("In keinem Bild"));
        assert!(judged(&[bright, clear]).contains("Nichts zu sehen bei 1 s."));
    }

    #[test]
    fn only_readable_text_outside_the_safe_area_is_mentioned() {
        let object = |text: Option<&str>, area: [f64; 4], visible: f64| StageObject { name: "a".into(), kind: "text".into(), area, world: [0.0; 3], size: [0.0; 3], distance: 1.0, visible, text: text.map(Into::into) };
        let objects = vec![
            object(Some("Drin"), [400.0, 300.0, 200.0, 80.0], 1.0),
            object(Some("Rand"), [1_700.0, 300.0, 200.0, 80.0], 1.0),
            object(Some("Verdeckt"), [1_700.0, 300.0, 200.0, 80.0], 0.2),
            object(None, [0.0, 0.0, 1_920.0, 1_080.0], 1.0),
        ];
        let hints = text_hints((1_920, 1_080), [(0.5, &objects), (1.0, &objects)].into_iter());
        assert_eq!(hints, ["Schrift „Rand“ reicht bei 0.5 s aus dem sicheren Bereich. Ist das Absicht?"]);
    }
}
