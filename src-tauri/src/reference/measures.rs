use super::analysis::Analysis;
use super::events::Easing;
use super::profile::{easing_name, number, percent, seconds};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const SAME_RATIO: f64 = 0.02;
const LENGTH_SLACK: f64 = 0.1;
const TEMPO_SHARE: f64 = 0.4;
const AREA_POINTS: f64 = 0.25;
const TOP_EASINGS: usize = 2;
const BRIGHTNESS_LEVELS: [f64; 2] = [0.25, 0.6];
const SATURATION_LEVELS: [f64; 2] = [0.06, 0.3];

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Measures {
    pub size: (u32, u32),
    pub seconds: f64,
    pub still: bool,
    pub per_second: f64,
    pub typical: f64,
    pub moving: f64,
    pub shot: Option<f64>,
    pub easings: Vec<Easing>,
    pub brightness: f64,
    pub saturation: f64,
    pub ground: f64,
}

pub struct Check {
    pub name: &'static str,
    pub passed: bool,
    pub wanted: String,
    pub found: String,
    pub advice: String,
}

impl Measures {
    pub fn of(analysis: &Analysis) -> Self {
        let seconds = analysis.range.seconds().max(0.1);
        let mut lengths: Vec<f64> = analysis.events.iter().filter(|event| !event.is_long()).map(|event| event.seconds()).collect();
        lengths.sort_by(f64::total_cmp);
        let mut counts: BTreeMap<Easing, usize> = BTreeMap::new();
        for event in &analysis.events {
            *counts.entry(event.easing).or_default() += 1;
        }
        let mut easings: Vec<(Easing, usize)> = counts.into_iter().collect();
        easings.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
        let frames = analysis.samples.len().max(1) as f64;
        let mean = |values: &mut dyn Iterator<Item = f32>| f64::from(values.sum::<f32>()) / frames;
        Self {
            size: analysis.size,
            seconds,
            still: analysis.still,
            per_second: analysis.events.len() as f64 / seconds,
            typical: lengths.get(lengths.len() / 2).copied().unwrap_or(0.0),
            moving: analysis.activity.iter().filter(|activity| **activity >= analysis.limit).count() as f64 / frames,
            shot: (!analysis.cuts.is_empty()).then(|| seconds / (analysis.cuts.len() + 1) as f64),
            easings: easings.into_iter().map(|(easing, _)| easing).collect(),
            brightness: mean(&mut analysis.samples.iter().map(|sample| sample.brightness)),
            saturation: mean(&mut analysis.samples.iter().map(|sample| sample.saturation)),
            ground: analysis.swatches.first().map_or(0.0, |swatch| f64::from(swatch.share)),
        }
    }

    pub fn has_short_phases(&self) -> bool {
        self.typical > 0.0
    }

    pub fn typical_text(&self) -> String {
        if self.has_short_phases() { seconds(self.typical) } else { "keine kurzen Phasen".into() }
    }

    pub fn compare(&self, found: &Self) -> Vec<Check> {
        let motion = if self.still { Vec::new() } else { self.compare_motion(found) };
        std::iter::once(self.compare_format(found)).chain(motion).chain(self.compare_colors(found)).collect()
    }

    fn compare_format(&self, found: &Self) -> Check {
        let ratio = |size: (u32, u32)| f64::from(size.0) / f64::from(size.1.max(1));
        let shaped = near(ratio(self.size), ratio(found.size), SAME_RATIO);
        let short = self.still || found.seconds <= self.seconds + LENGTH_SLACK;
        let written = |measures: &Self| format!("{}×{}, {}", measures.size.0, measures.size.1, seconds(measures.seconds));
        Check {
            name: "Format",
            passed: shaped && short,
            wanted: written(self),
            found: written(found),
            advice: if shaped { "kürzer als die Vorlage bleiben" } else { "gleiches Seitenverhältnis nehmen" }.into(),
        }
    }

    fn compare_motion(&self, found: &Self) -> Vec<Check> {
        let shot = |shot: Option<f64>| shot.map_or("keine Schnitte".to_string(), seconds);
        let easings = |easings: &[Easing]| easings.iter().take(TOP_EASINGS).map(|easing| easing_name(*easing)).collect::<Vec<_>>().join(", ");
        vec![
            Check {
                name: "Phasen je Sekunde",
                passed: near(self.per_second, found.per_second, TEMPO_SHARE),
                wanted: number(self.per_second, 2),
                found: number(found.per_second, 2),
                advice: if found.per_second > self.per_second {
                    "Bewegungen überlappen lassen, damit sie eine Phase bilden, oder streichen"
                } else {
                    "Bewegungen durch mindestens 0,25 s Stillstand trennen oder weitere setzen"
                }
                .into(),
            },
            Check {
                name: "Typische Dauer",
                passed: near(self.typical, found.typical, TEMPO_SHARE),
                wanted: self.typical_text(),
                found: found.typical_text(),
                advice: match (self.has_short_phases(), found.has_short_phases()) {
                    _ if found.per_second == 0.0 => "Bewegungen setzen, bisher steht alles still",
                    _ if self.per_second == 0.0 => "Bewegungen streichen, die Vorlage hat keine",
                    (false, _) => "Bewegungen ohne Pause ineinander laufen lassen",
                    (true, false) => "die durchgehende Bewegung durch Stillstand in kurze Phasen teilen",
                    _ if found.typical > self.typical => "duration verkürzen und Ebenen mit layerOffset 0 gemeinsam starten",
                    _ => "duration verlängern oder Ebenen weiter versetzen",
                }
                .into(),
            },
            Check {
                name: "Bewegte Zeit",
                passed: (self.moving - found.moving).abs() <= AREA_POINTS,
                wanted: percent(self.moving as f32),
                found: percent(found.moving as f32),
                advice: if found.moving > self.moving {
                    "Schleifen und langsame Fahrten kürzen, dazwischen alles stillstehen lassen"
                } else {
                    "großflächige Bewegung durchlaufen lassen, stärker als ein Achtel der kräftigsten, oder die kräftigste abschwächen"
                }
                .into(),
            },
            Check {
                name: "Schnitt",
                passed: match (self.shot, found.shot) {
                    (Some(wanted), Some(found)) => near(wanted, found, TEMPO_SHARE),
                    (None, None) => true,
                    _ => false,
                },
                wanted: shot(self.shot),
                found: shot(found.shot),
                advice: match (self.shot, found.shot) {
                    (None, _) => "Wechsel überblenden oder schieben statt hart zu schneiden".into(),
                    (Some(wanted), None) => format!("alle {} den ganzen Inhalt im selben Bild wechseln, möglichst samt Grundfarbe", seconds(wanted)),
                    (Some(wanted), Some(found)) if found < wanted => "weniger harte Wechsel".into(),
                    _ => "mehr harte Wechsel, jeder mit anderem Grund oder ganz anderem, großem Motiv".into(),
                },
            },
            Check {
                name: "Beschleunigung",
                passed: self.easings.first().is_none_or(|easing| found.easings.iter().take(TOP_EASINGS).any(|other| other == easing)),
                wanted: easings(&self.easings[..self.easings.len().min(1)]),
                found: if found.easings.is_empty() { "keine Animation".into() } else { easings(&found.easings) },
                advice: self.easings.first().map(|easing| easing_advice(*easing)).unwrap_or_default().into(),
            },
        ]
    }

    fn compare_colors(&self, found: &Self) -> Vec<Check> {
        let leveled = |name, wanted: f64, found: f64, limits: [f64; 2], more: &str, less: &str| Check {
            name,
            passed: level(wanted, limits) == level(found, limits),
            wanted: percent(wanted as f32),
            found: percent(found as f32),
            advice: if found < wanted { more } else { less }.into(),
        };
        vec![
            leveled("Helligkeit", self.brightness, found.brightness, BRIGHTNESS_LEVELS, "hellere oder größere helle Flächen", "dunklere oder größere dunkle Flächen"),
            leveled("Sättigung", self.saturation, found.saturation, SATURATION_LEVELS, "kräftigere oder größere bunte Flächen", "gedämpftere oder kleinere bunte Flächen"),
            Check {
                name: "Grundfläche",
                passed: (self.ground - found.ground).abs() <= AREA_POINTS,
                wanted: percent(self.ground as f32),
                found: percent(found.ground as f32),
                advice: if found.ground > self.ground { "mehr Farben oder Formen, die häufigste Farbe deckt zu viel" } else { "eine Farbe als Grund ruhiger stehen lassen" }.into(),
            },
        ]
    }
}

fn easing_advice(easing: Easing) -> &'static str {
    match easing {
        Easing::Out => "bei den meisten Phasen ease snappy oder interpolation easyEaseIn, alle Ebenen gleichzeitig und genau auf dem Schnitt starten",
        Easing::In => "bei den meisten Phasen interpolation easyEaseOut, alle Ebenen gleichzeitig enden lassen",
        Easing::InOut => "bei den meisten Phasen interpolation easyEase oder mehrere Ebenen leicht versetzt",
        Easing::Linear => "bei den meisten Phasen ease oder interpolation linear, ohne Überschwingen",
    }
}

fn near(wanted: f64, found: f64, share: f64) -> bool {
    (found - wanted).abs() <= wanted.abs() * share
}

fn level(value: f64, limits: [f64; 2]) -> usize {
    limits.iter().filter(|limit| value >= **limit).count()
}

#[cfg(test)]
#[path = "measures_tests.rs"]
mod tests;
