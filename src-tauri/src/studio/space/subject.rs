use super::level::Bounds;
use crate::reference::palette::opaque;
use l8engine_engine::raster::{Image, resample};

const SIDE: f64 = 128.0;
const BORDER: f64 = 0.06;
const GROUPS: usize = 5;
const ROUNDS: usize = 8;
const LARGE_SHARE: f64 = 0.25;
const SIDE_SHARE: f64 = 0.15;
const CENTER_PULL: f64 = 1.6;
const SMOOTHING: usize = 2;
const LEVELS: usize = 64;
const LEAST_AREA: f64 = 0.015;
const MOST_AREA: f64 = 0.72;
const LEAST_LEAD: f64 = 2.2;
const TRIM: f64 = 0.006;
const NEAR: f64 = 0.35;

type Tone = [f64; 3];

struct Grid {
    width: usize,
    height: usize,
    values: Vec<f64>,
}

fn tone(pixel: [f32; 4]) -> Tone {
    let [red, green, blue] = opaque(pixel).map(f64::from);
    let light = 0.299 * red + 0.587 * green + 0.114 * blue;
    [light * 0.7, (red - light) * 1.3, (blue - light) * 1.3]
}

fn gap(a: Tone, b: Tone) -> f64 {
    (0..3).map(|axis| (a[axis] - b[axis]).powi(2)).sum::<f64>().sqrt()
}

fn nearest(centers: &[Tone], tone: Tone) -> usize {
    (0..centers.len()).min_by(|a, b| gap(tone, centers[*a]).total_cmp(&gap(tone, centers[*b]))).unwrap_or(0)
}

fn groups(tones: &[Tone]) -> Vec<Tone> {
    let mut centers: Vec<Tone> = vec![tones[tones.len() / 2]];
    while centers.len() < GROUPS {
        let far = |tone: &&Tone| gap(**tone, centers[nearest(&centers, **tone)]);
        let Some(next) = tones.iter().max_by(|a, b| far(a).total_cmp(&far(b))) else { break };
        centers.push(*next);
    }
    for _ in 0..ROUNDS {
        let mut sums = vec![([0.0; 3], 0.0); centers.len()];
        for tone in tones {
            let (sum, count) = &mut sums[nearest(&centers, *tone)];
            *count += 1.0;
            sum.iter_mut().zip(tone).for_each(|(sum, value)| *sum += value);
        }
        for (center, (sum, count)) in centers.iter_mut().zip(sums).filter(|(_, (_, count))| *count > 0.0) {
            *center = sum.map(|value| value / count);
        }
    }
    centers
}

fn surroundings(sides: [Vec<Tone>; 4]) -> Vec<Tone> {
    let all: Vec<Tone> = sides.iter().flatten().copied().collect();
    let centers = groups(&all);
    let share = |tones: &[Tone], center: usize| tones.iter().filter(|tone| nearest(&centers, **tone) == center).count() as f64 / tones.len().max(1) as f64;
    let is_behind = |center: &usize| share(&all, *center) >= LARGE_SHARE || sides.iter().filter(|side| share(side, *center) >= SIDE_SHARE).count() >= 2;
    let behind: Vec<Tone> = (0..centers.len()).filter(is_behind).map(|center| centers[center]).collect();
    if behind.is_empty() { centers } else { behind }
}

fn smoothed(grid: &Grid) -> Vec<f64> {
    let (width, height) = (grid.width as i64, grid.height as i64);
    let reach = SMOOTHING as i64;
    let mean = |index: usize| {
        let (x, y) = (index as i64 % width, index as i64 / width);
        let spots = (y - reach..=y + reach).flat_map(|y| (x - reach..=x + reach).map(move |x| (x, y))).filter(|(x, y)| *x >= 0 && *y >= 0 && *x < width && *y < height);
        let (sum, count) = spots.fold((0.0, 0.0), |(sum, count), (x, y)| (sum + grid.values[(y * width + x) as usize], count + 1.0));
        sum / count
    };
    (0..grid.values.len()).map(mean).collect()
}

fn standing_out(image: &Image) -> Option<Grid> {
    let (width, height) = (image.width as usize, image.height as usize);
    let tones: Vec<Tone> = image.data.iter().map(|pixel| tone(*pixel)).collect();
    let edge = ((width.min(height) as f64 * BORDER).ceil() as usize).max(1);
    let strip = |inside: &dyn Fn(usize, usize) -> bool| (0..tones.len()).filter(|index| inside(index % width, index / width)).map(|index| tones[index]).collect::<Vec<Tone>>();
    let centers = surroundings([strip(&|x, _| x < edge), strip(&|_, y| y < edge), strip(&|x, _| x + edge >= width), strip(&|_, y| y + edge >= height)]);
    let pull = |index: usize| {
        let (x, y) = ((index % width) as f64 / width as f64 - 0.5, (index / width) as f64 / height as f64 - 0.5);
        (-CENTER_PULL * (x * x + y * y) * 2.0).exp()
    };
    let values = tones.iter().enumerate().map(|(index, tone)| centers.iter().map(|center| gap(*tone, *center)).fold(f64::INFINITY, f64::min) * pull(index)).collect();
    let grid = Grid { width, height, values };
    Some(Grid { values: smoothed(&grid), ..grid })
}

fn split(values: &[f64]) -> Option<f64> {
    let most = values.iter().copied().fold(0.0, f64::max);
    if most < 0.05 {
        return None;
    }
    let mut counts = [0.0; LEVELS];
    for value in values {
        counts[((value / most * LEVELS as f64) as usize).min(LEVELS - 1)] += 1.0;
    }
    let total: f64 = counts.iter().sum();
    let sum: f64 = counts.iter().enumerate().map(|(level, count)| level as f64 * count).sum();
    let (mut below, mut below_sum, mut best) = (0.0, 0.0, (0.0, 0));
    for (level, count) in counts.iter().enumerate() {
        below += count;
        below_sum += level as f64 * count;
        let above = total - below;
        if below == 0.0 || above == 0.0 {
            continue;
        }
        let score = below * above * (below_sum / below - (sum - below_sum) / above).powi(2);
        if score > best.0 {
            best = (score, level + 1);
        }
    }
    Some(best.1 as f64 / LEVELS as f64 * most)
}

fn parts(grid: &Grid, limit: f64) -> Vec<Vec<usize>> {
    let mut open: Vec<bool> = grid.values.iter().map(|value| *value >= limit).collect();
    let mut found = Vec::new();
    for start in 0..open.len() {
        if !std::mem::take(&mut open[start]) {
            continue;
        }
        let (mut part, mut next) = (Vec::new(), vec![start]);
        while let Some(index) = next.pop() {
            part.push(index);
            let (x, y) = (index % grid.width, index / grid.width);
            let around = [(x > 0).then(|| index - 1), (x + 1 < grid.width).then(|| index + 1), (y > 0).then(|| index - grid.width), (y + 1 < grid.height).then(|| index + grid.width)];
            for index in around.into_iter().flatten() {
                if std::mem::take(&mut open[index]) {
                    next.push(index);
                }
            }
        }
        found.push(part);
    }
    found
}

fn trimmed(mut places: Vec<usize>) -> (f64, f64) {
    places.sort_unstable();
    let cut = (places.len() as f64 * TRIM) as usize;
    (places[cut] as f64, places[places.len() - 1 - cut] as f64 + 1.0)
}

pub fn find(image: &Image) -> Option<Bounds> {
    let scale = (SIDE / f64::from(image.width.max(image.height))).min(1.0);
    let small = resample(image, ((f64::from(image.width) * scale).round() as u32).max(8), ((f64::from(image.height) * scale).round() as u32).max(8));
    let grid = standing_out(&small)?;
    let limit = split(&grid.values)?;
    let weight = |part: &Vec<usize>| part.iter().map(|index| grid.values[*index]).sum::<f64>();
    let mut parts = parts(&grid, limit);
    parts.sort_by(|a, b| weight(b).total_cmp(&weight(a)));
    let main = weight(parts.first()?);
    let kept: Vec<usize> = parts.iter().take_while(|part| weight(part) >= main * NEAR).flatten().copied().collect();
    let share = kept.len() as f64 / grid.values.len() as f64;
    let mean = |inside: bool| {
        let chosen: Vec<f64> = grid.values.iter().filter(|value| (**value >= limit) == inside).copied().collect();
        chosen.iter().sum::<f64>() / chosen.len().max(1) as f64
    };
    if !(LEAST_AREA..=MOST_AREA).contains(&share) || mean(true) < mean(false) * LEAST_LEAD {
        return None;
    }
    let (left, right) = trimmed(kept.iter().map(|index| index % grid.width).collect());
    let (top, bottom) = trimmed(kept.iter().map(|index| index / grid.width).collect());
    let (across, down) = (f64::from(image.width) / grid.width as f64, f64::from(image.height) / grid.height as f64);
    Some([left * across, top * down, right * across, bottom * down])
}
