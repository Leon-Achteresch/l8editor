//! Read only the selected item's recorded colour context. No inference from file contents,
//! settings edits, render, profile assignment or monitor calibration takes place here.
use super::{CommandSpec, bad};
use crate::{Result, Session, query};
use l8engine_project::{ColorEngine, ColorSpace, Footage, FootageKind, ItemId, ItemKind};
use l8engine_render::color::Pipe;
use serde_json::{Value, json};

fn profile(space: ColorSpace) -> Value {
    json!({"id":space.id(),"label":space.label()})
}
fn visual(footage: &Footage) -> bool {
    matches!(footage.kind, FootageKind::Still | FootageKind::Sequence | FootageKind::Video)
}

fn context(s: &mut Session, p: &Value) -> Result<Value> {
    let id = ItemId(p["item"].as_u64().ok_or_else(|| bad("project.colorContext", "select an explicit project item"))?);
    let item = s.project.item(id).ok_or_else(|| bad("project.colorContext", "project item no longer exists"))?;
    let original = match &item.kind {
        ItemKind::Footage(footage) if visual(footage) => Some(footage),
        _ => None,
    };
    // Session::render_rgba8 uses the default CurrentSettings proxy policy. The renderer also
    // requires has_video; an enabled audio-only proxy therefore is not an image source.
    let proxy = item.proxy.as_deref().filter(|proxy| proxy.enabled && proxy.footage.has_video && !proxy.footage.missing);
    let footage = proxy.map(|proxy| &proxy.footage).or(original);
    let scope = if proxy.is_some() {
        "proxy"
    } else if original.is_some() {
        "original"
    } else {
        "notApplicable"
    };
    let settings = &s.project.settings;
    let pipe = Pipe::of(settings);
    let input = footage
        .filter(|footage| !footage.preserve_rgb && (pipe.space.is_some() || pipe.media_in(footage).is_some()))
        .map(|footage| footage.color_profile.unwrap_or(ColorSpace::Srgb));
    let display = &s.prefs.previews.display_profile;
    let display_space = ColorSpace::parse(display);
    let viewer = &s.state.viewer;
    Ok(json!({
        "revision":s.revision,"prefsRevision":s.prefs_revision,
        "item":{"id":id.0,"name":item.name,"type":item.type_name()},
        "source":{"scope":scope,"profile":footage.and_then(|f| f.color_profile).map(profile),
            "originalProfile":original.and_then(|f| f.color_profile).map(profile),
            "inputProfile":input.map(profile),"linearLight":footage.map(|f| f.linear_light),
            "preserveRgb":footage.map(|f| f.preserve_rgb),"proxyPresent":item.proxy.is_some()},
        "project":{"engine":match settings.color_engine { ColorEngine::Adobe=>"adobe",ColorEngine::Ocio=>"ocio" },
            "workingSpace":pipe.space.map(profile),"workingLinear":pipe.linear,"workingGamma":if pipe.space.is_none() { Some(if pipe.gamma24 { 2.4 } else { 2.2 }) } else { None },
            "blendLinear":pipe.linear || pipe.linear_blend,"outputSpace":profile(pipe.out),"bitDepth":settings.bit_depth.label()},
        "viewer":{"displayColorManagement":viewer.display_color_management,"displayConfigured":display,
            "displayRecognized":display_space.is_some(),"displayResolved":profile(display_space.unwrap_or(ColorSpace::Srgb)),
            "simulation":viewer.simulation.profile.label(),"simulationPreserveRgb":viewer.simulation.preserve_rgb}
    }))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!(
        "project.colorContext",
        "Source Color Context",
        "{item} → recorded source/proxy profile, project colour pipeline and viewer configuration (read only)",
        context
    )]
}

#[cfg(test)]
mod tests;
