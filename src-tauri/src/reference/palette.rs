use l8engine_engine::raster::Image;

const LEVELS: usize = 32;
const MAX_COLORS: usize = 6;
const MIN_SHARE: f32 = 0.01;
const MERGE_DISTANCE: f32 = 0.09;
const FLAT_COVERAGE: f64 = 0.9;
const CHROMA_NEUTRAL: f32 = 0.03;

#[derive(Clone, Debug, PartialEq)]
pub struct Swatch {
    pub hex: String,
    pub share: f32,
    pub chroma: f32,
}

#[derive(Clone)]
pub struct Histogram {
    bins: Vec<Bin>,
    total: f64,
}

#[derive(Clone, Copy, Default)]
struct Bin {
    count: f64,
    sum: [f64; 3],
}

impl Default for Histogram {
    fn default() -> Self {
        Self { bins: vec![Bin::default(); LEVELS * LEVELS * LEVELS], total: 0.0 }
    }
}

impl Histogram {
    pub fn add(&mut self, frame: &Image) {
        for pixel in &frame.data {
            let color = opaque(*pixel);
            let bin = &mut self.bins[bin_of(color)];
            bin.count += 1.0;
            for (sum, value) in bin.sum.iter_mut().zip(color) {
                *sum += f64::from(value);
            }
        }
        self.total += frame.data.len() as f64;
    }

    pub fn swatches(&self) -> Vec<Swatch> {
        let mut clusters: Vec<Cluster> = Vec::new();
        for (color, count) in self.ranked() {
            let lab = oklab(color);
            let nearest = clusters
                .iter_mut()
                .map(|cluster| (distance(cluster.lab(), lab), cluster))
                .min_by(|a, b| a.0.total_cmp(&b.0))
                .filter(|(distance, _)| *distance < MERGE_DISTANCE);
            match nearest {
                Some((_, cluster)) => cluster.add(color, count),
                None => clusters.push(Cluster { sum: color.map(|value| f64::from(value) * count), count }),
            }
        }
        let mut swatches: Vec<Swatch> = clusters.iter().map(|cluster| cluster.swatch(self.total)).filter(|swatch| swatch.share >= MIN_SHARE).collect();
        swatches.sort_by(|a, b| weight(b).total_cmp(&weight(a)));
        swatches.truncate(MAX_COLORS);
        swatches.sort_by(|a, b| b.share.total_cmp(&a.share));
        swatches
    }

    pub fn tones(&self) -> usize {
        let mut covered = 0.0;
        self.ranked()
            .take_while(|(_, count)| {
                let open = covered < self.total * FLAT_COVERAGE;
                covered += count;
                open
            })
            .count()
    }

    pub fn dominant(&self) -> [f32; 3] {
        self.ranked().next().map_or([0.0; 3], |(color, _)| color)
    }

    fn ranked(&self) -> impl Iterator<Item = ([f32; 3], f64)> + '_ {
        let mut bins: Vec<&Bin> = self.bins.iter().filter(|bin| bin.count > 0.0).collect();
        bins.sort_by(|a, b| b.count.total_cmp(&a.count));
        bins.into_iter().map(|bin| (bin.sum.map(|sum| (sum / bin.count) as f32), bin.count))
    }
}

struct Cluster {
    sum: [f64; 3],
    count: f64,
}

impl Cluster {
    fn color(&self) -> [f32; 3] {
        self.sum.map(|sum| (sum / self.count) as f32)
    }

    fn lab(&self) -> [f32; 3] {
        oklab(self.color())
    }

    fn add(&mut self, color: [f32; 3], count: f64) {
        for (sum, value) in self.sum.iter_mut().zip(color) {
            *sum += f64::from(value) * count;
        }
        self.count += count;
    }

    fn swatch(&self, total: f64) -> Swatch {
        let [_, a, b] = self.lab();
        Swatch { hex: hex(self.color()), share: (self.count / total.max(1.0)) as f32, chroma: a.hypot(b) }
    }
}

fn weight(swatch: &Swatch) -> f32 {
    let accent = if swatch.chroma > CHROMA_NEUTRAL { 1.0 + swatch.chroma * 8.0 } else { 1.0 };
    swatch.share.sqrt() * accent
}

pub fn opaque(pixel: [f32; 4]) -> [f32; 3] {
    [pixel[0], pixel[1], pixel[2]].map(|value| value.clamp(0.0, 1.0))
}

fn bin_of(color: [f32; 3]) -> usize {
    color.iter().fold(0, |index, value| index * LEVELS + ((value * LEVELS as f32) as usize).min(LEVELS - 1))
}

pub fn hex(color: [f32; 3]) -> String {
    let [r, g, b] = color.map(|value| (value * 255.0).round() as u8);
    format!("#{r:02X}{g:02X}{b:02X}")
}

pub fn oklab(color: [f32; 3]) -> [f32; 3] {
    let [r, g, b] = color.map(l8engine_engine::color::srgb_to_linear);
    let l = (0.412_221_46 * r + 0.536_332_55 * g + 0.051_445_995 * b).cbrt();
    let m = (0.211_903_5 * r + 0.680_699_5 * g + 0.107_396_96 * b).cbrt();
    let s = (0.088_302_46 * r + 0.281_718_85 * g + 0.629_978_7 * b).cbrt();
    [
        0.210_454_26 * l + 0.793_617_8 * m - 0.004_072_047 * s,
        1.977_998_5 * l - 2.428_592_2 * m + 0.450_593_7 * s,
        0.025_904_037 * l + 0.782_771_77 * m - 0.808_675_77 * s,
    ]
}

pub fn distance(a: [f32; 3], b: [f32; 3]) -> f32 {
    a.iter().zip(b).map(|(a, b)| (a - b).powi(2)).sum::<f32>().sqrt()
}
