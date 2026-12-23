use super::{ANCHORS, Amount, Goal, Guide, LayerKind, MAX_STEPS, MAX_TEXT_CHARS, Preset, Property};
use l8engine_automation::Backend;
use l8engine_engine::project::{Comp, Layer, LayerSource};
use serde_json::Value;

const TIME_TOLERANCE: f64 = 0.3;
const START_TOLERANCE: f64 = 0.05;
const END_TOLERANCE: f64 = 0.1;
const NO_COMP: &str = "Es ist keine Komposition offen. Beginne mit einem Schritt `comp` am Anker `welcome.new`.";

struct Walk {
    open: bool,
    duration: Option<f64>,
    layer: Option<bool>,
    time: Option<f64>,
    last_key: f64,
    animated: Vec<Property>,
}

pub fn check(backend: &mut Backend, input: &Value) -> Result<(Guide, Option<u64>), String> {
    let guide: Guide = serde_json::from_value(input.clone()).map_err(|error| format!("Die Führung ist unvollständig: {error}"))?;
    if guide.title.trim().is_empty() {
        return Err("Der Titel fehlt.".into());
    }
    if guide.steps.is_empty() || guide.steps.len() > MAX_STEPS {
        return Err(format!("Eine Führung hat 1 bis {MAX_STEPS} Schritte."));
    }
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let comp = session.active_comp();
    let layer = match (&guide.layer, comp) {
        (Some(wanted), Some(comp)) => Some(find_layer(comp, wanted)?),
        (Some(_), None) => return Err(NO_COMP.into()),
        (None, _) => None,
    };
    let mut walk = Walk {
        open: comp.is_some(),
        duration: comp.map(|comp| comp.duration.seconds()),
        layer: layer.map(|(_, is_text)| is_text),
        time: comp.map(|_| session.time().seconds()),
        last_key: 0.0,
        animated: comp.zip(layer).map(|(comp, (id, _))| animated(comp, id)).unwrap_or_default(),
    };
    for (index, step) in guide.steps.iter().enumerate() {
        let length = step.text.trim().chars().count();
        if length == 0 || length > MAX_TEXT_CHARS {
            return Err(format!("Schritt {}: Der Text braucht 1 bis {MAX_TEXT_CHARS} Zeichen.", index + 1));
        }
        walk.anchor(&step.anchor, &step.done)
            .and_then(|()| walk.goal(&step.done))
            .map_err(|error| format!("Schritt {}: {error}", index + 1))?;
    }
    Ok((guide, layer.map(|(id, _)| id)))
}

fn find_layer(comp: &Comp, wanted: &Value) -> Result<(u64, bool), String> {
    let id = wanted.as_u64().or_else(|| wanted.as_str().and_then(|text| text.trim().parse().ok()));
    let found = |layer: &Layer| (layer.id.0, matches!(layer.source, LayerSource::Text));
    if let Some(layer) = comp.layers.iter().find(|layer| Some(layer.id.0) == id) {
        return Ok(found(layer));
    }
    let named: Vec<_> = comp.layers.iter().filter(|layer| wanted.as_str() == Some(layer.name.as_str())).collect();
    match named.as_slice() {
        [layer] => Ok(found(layer)),
        [] => Err(format!(
            "Die Ebene {wanted} gibt es nicht. Vorhanden: {}",
            comp.layers.iter().map(|layer| format!("\"{}\" (Id {})", layer.name, layer.id.0)).collect::<Vec<_>>().join(", ")
        )),
        _ => Err(format!("Der Name {wanted} kommt mehrfach vor. Nimm die Id.")),
    }
}

fn animated(comp: &Comp, id: u64) -> Vec<Property> {
    let Some(layer) = comp.layers.iter().find(|layer| layer.id.0 == id) else { return Vec::new() };
    [Property::Position, Property::Scale, Property::Opacity]
        .into_iter()
        .filter(|property| layer.props.prop(property.path()).is_some_and(|prop| !prop.keys.is_empty() || prop.expr.is_some()))
        .collect()
}

pub fn preset_properties(preset: Preset) -> &'static [Property] {
    match preset {
        Preset::Fade => &[Property::Opacity],
        Preset::Rise => &[Property::Opacity, Property::Position],
        Preset::Slide => &[Property::Position],
        Preset::Pop => &[Property::Opacity, Property::Scale],
    }
}

fn key_tolerance(at: f64) -> f64 {
    if at == 0.0 { TIME_TOLERANCE } else { TIME_TOLERANCE.min(at / 2.0) }
}

fn fitting_anchors(goal: &Goal) -> &'static [&'static str] {
    match goal {
        Goal::Comp { .. } => &["welcome.new", "preview.comp", "comp.create", "comp.format", "comp.duration", "comp.apply"],
        Goal::AddLayer { layer: LayerKind::Text } => &["timeline.add.text"],
        Goal::AddLayer { layer: LayerKind::Solid } => &["timeline.add.solid"],
        Goal::AddLayer { layer: LayerKind::Shape } => &["timeline.add.shape"],
        Goal::AddLayer { layer: LayerKind::Media } => &["media.import"],
        Goal::Select => &["timeline.layer", "preview.canvas"],
        Goal::Time { .. } => &["timeline.ruler", "preview.start", "preview.end"],
        Goal::Preset { .. } => &["motion.card"],
        Goal::Effect { .. } => &["effects.search"],
        Goal::Timing { .. } => &["timeline.layer.start", "timeline.layer.end"],
        Goal::Play => &["preview.play"],
        Goal::Export => &["export.start"],
        Goal::Open { .. } => &["header.export", "library.media", "library.effects", "library.addons", "library.scene3d", "effects.effects", "effects.motions", "inspector.properties", "inspector.composition", "inspector.transform", "inspector.text", "timeline.add", "timeline.layers"],
        Goal::Value { .. } | Goal::Keyframe { .. } | Goal::Text { .. } => &[],
    }
}

fn known_anchor(id: &str) -> Result<&'static super::Anchor, String> {
    ANCHORS.get(id).ok_or_else(|| {
        let area = id.split('.').next().unwrap_or_default();
        let near: Vec<&str> = ANCHORS.keys().filter(|known| known.split('.').next() == Some(area)).map(String::as_str).collect();
        let near = if near.is_empty() { ANCHORS.keys().map(String::as_str).collect() } else { near };
        format!("Den Anker `{id}` gibt es nicht. Möglich: {}", near.join(", "))
    })
}

fn has_shape(property: Property, value: &Amount) -> bool {
    let parts = value.parts();
    let lengths = match property {
        Property::Position => 1..=3,
        Property::Scale => 2..=3,
        Property::Rotation | Property::Opacity => 1..=1,
        Property::Text => return false,
    };
    lengths.contains(&parts.len())
        && parts.iter().all(|part| part.is_finite())
        && (property != Property::Opacity || parts.iter().all(|part| (0.0..=100.0).contains(part)))
}

impl Walk {
    fn anchor(&self, id: &str, goal: &Goal) -> Result<(), String> {
        let anchor = known_anchor(id)?;
        let wanted = match goal {
            Goal::Value { property, .. } | Goal::Keyframe { property, .. } => Some(*property),
            Goal::Text { .. } => Some(Property::Text),
            _ => {
                let fitting = fitting_anchors(goal);
                return if fitting.contains(&id) { self.position(id, goal) } else { Err(format!("Der Anker `{id}` passt nicht zu `done`. Möglich: {}", fitting.join(", "))) };
            }
        };
        if anchor.property == wanted || (id == "preview.canvas" && matches!(goal, Goal::Value { property: Property::Position, .. })) {
            return Ok(());
        }
        Err(format!("Der Anker `{id}` gehört nicht zur Eigenschaft in `done`."))
    }

    fn position(&self, id: &str, goal: &Goal) -> Result<(), String> {
        let Goal::Time { at } = goal else { return Ok(()) };
        let end = self.duration.unwrap_or(f64::MAX);
        if (id == "preview.start" && *at > START_TOLERANCE) || (id == "preview.end" && end - at > END_TOLERANCE) {
            return Err(format!("`{id}` springt nicht auf {at} s. Nimm `timeline.ruler`."));
        }
        Ok(())
    }

    fn goal(&mut self, goal: &Goal) -> Result<(), String> {
        if !self.open && !matches!(goal, Goal::Comp { .. }) {
            return Err(NO_COMP.into());
        }
        match goal {
            Goal::Comp { width, height, duration } => {
                if [width, height, duration].into_iter().flatten().any(|size| !size.is_finite() || *size <= 0.0) {
                    return Err("Maße und Dauer müssen größer als 0 sein.".into());
                }
                self.open = true;
                self.duration = duration.or(self.duration);
            }
            Goal::AddLayer { layer } => {
                self.layer = Some(*layer == LayerKind::Text);
                self.animated.clear();
            }
            Goal::Select => self.needs_layer("select")?,
            Goal::Time { at } => {
                self.in_range(*at)?;
                self.time = Some(*at);
            }
            Goal::Value { property, value } => {
                self.needs_layer("value")?;
                shaped(*property, value)?;
            }
            Goal::Keyframe { property, at, value } => {
                self.needs_layer("keyframe")?;
                shaped(*property, value)?;
                self.in_range(*at)?;
                self.last_key = self.last_key.max(*at);
                self.animated.push(*property);
                if let Some(time) = self.time.filter(|time| (time - at).abs() > key_tolerance(*at)) {
                    return Err(format!("Der Keyframe soll bei {at} s sitzen, der Abspielkopf steht dann aber bei {time} s. Setz davor einen Schritt `time`."));
                }
            }
            Goal::Preset { preset, .. } => {
                self.needs_layer("preset")?;
                let properties = preset_properties(*preset);
                if properties.iter().any(|property| self.animated.contains(property)) {
                    return Err("Die Ebene hat hier schon eine Animation, `preset` geht deshalb nicht. Nimm `keyframe`.".into());
                }
                self.animated.extend(properties);
            }
            Goal::Text { .. } => {
                self.needs_layer("text")?;
                if self.layer == Some(false) {
                    return Err("`text` geht nur bei einer Textebene.".into());
                }
            }
            Goal::Effect { effect } => {
                self.needs_layer("effect")?;
                let known = l8engine_engine::effects::lookup(effect).ok_or_else(|| format!("Den Effekt `{effect}` gibt es nicht. Such ihn mit list_effects."))?;
                if !known.name.eq_ignore_ascii_case(effect) {
                    return Err(format!("In der App heißt der Effekt `{}`. Nimm diesen Namen.", known.name));
                }
            }
            Goal::Timing { start, end } => {
                self.needs_layer("timing")?;
                if start.is_none() && end.is_none() {
                    return Err("`timing` braucht start oder end.".into());
                }
                for at in [start, end].into_iter().flatten() {
                    self.in_range(*at)?;
                }
                if start.zip(*end).is_some_and(|(start, end)| start >= end) {
                    return Err("start muss vor end liegen.".into());
                }
            }
            Goal::Play => {
                if self.last_key > 0.0 && self.time.is_some_and(|time| time + key_tolerance(self.last_key) >= self.last_key) {
                    return Err("Der Abspielkopf steht am Ende der Bewegung, beim Abspielen wäre nichts zu sehen. Setz davor einen Schritt `time` auf den Anfang.".into());
                }
                self.time = None;
            }
            Goal::Open { anchor } => {
                known_anchor(anchor)?;
            }
            Goal::Export => {}
        }
        Ok(())
    }

    fn needs_layer(&self, kind: &str) -> Result<(), String> {
        self.layer
            .map(|_| ())
            .ok_or_else(|| format!("`{kind}` braucht `layer` in der Führung oder davor einen Schritt `addLayer`."))
    }

    fn in_range(&self, at: f64) -> Result<(), String> {
        let end = self.duration.unwrap_or(f64::MAX);
        if at.is_finite() && (0.0..=end).contains(&at) {
            return Ok(());
        }
        Err(format!("{at} s liegt außerhalb der Komposition (0 bis {end} s)."))
    }
}

fn shaped(property: Property, value: &Amount) -> Result<(), String> {
    if has_shape(property, value) {
        return Ok(());
    }
    Err("Der Wert passt nicht: Position und Skalierung brauchen [x, y], Drehung [Grad], Deckkraft [0 bis 100].".into())
}
