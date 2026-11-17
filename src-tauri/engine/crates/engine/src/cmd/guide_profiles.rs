//! Named local profiles wrap the existing guide-file document. Applying only appends
//! guides to an explicit, unchanged active composition; labels stay in the local library.
use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};
use l8engine_project::{Comp, Guide, ItemId};
use serde::Deserialize;
use serde_json::{Value, json};

const COMMAND: &str = "view.guideProfile";
const MAX_GUIDES: usize = 128;
const MAX_TARGET_GUIDES: usize = 512;

fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad(COMMAND, message)
}

/// Keep exactly the established view.exportGuides document, including optional percent.
pub(super) fn document(comp: &Comp) -> Value {
    json!({"l8engineGuides":1,"width":comp.width,"height":comp.height,"guides":comp.guides})
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ProfileGuide {
    vertical: bool,
    position: f64,
    #[serde(default)]
    percent: bool,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GuideDocument {
    #[serde(rename = "l8engineGuides")]
    version: u32,
    width: u32,
    height: u32,
    guides: Vec<ProfileGuide>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Profile {
    version: u32,
    name: String,
    platform: String,
    usage: String,
    reviewed_on: String,
    document: GuideDocument,
}

fn label(value: &str, max: usize) -> bool {
    !value.is_empty() && value == value.trim() && value.chars().count() <= max && !value.chars().any(char::is_control)
}

fn review_date(value: &str) -> bool {
    if value.len() != 10 || value.as_bytes()[4] != b'-' || value.as_bytes()[7] != b'-' {
        return false;
    }
    if !value.bytes().enumerate().all(|(i, byte)| matches!(i, 4 | 7) || byte.is_ascii_digit()) {
        return false;
    }
    let year = value[..4].parse::<u32>().unwrap_or(0);
    let month = value[5..7].parse::<u32>().unwrap_or(0);
    let day = value[8..].parse::<u32>().unwrap_or(0);
    let days = match month {
        2 if year % 400 == 0 || (year % 4 == 0 && year % 100 != 0) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        _ => 0,
    };
    year > 0 && day > 0 && day <= days
}

fn guides(raw: &Value, allow_empty: bool) -> Result<(GuideDocument, Vec<Guide>)> {
    let doc: GuideDocument = serde_json::from_value(raw.clone()).map_err(|_| invalid("Guide-Daten sind beschädigt oder nicht kompatibel."))?;
    if doc.version != 1
        || !(1..=30_000).contains(&doc.width)
        || !(1..=30_000).contains(&doc.height)
        || doc.guides.len() > MAX_GUIDES
        || (!allow_empty && doc.guides.is_empty())
    {
        return Err(invalid("Ein Profil benötigt 1–128 Guides und ein gültiges Format."));
    }
    let mut result = Vec::with_capacity(doc.guides.len());
    for guide in &doc.guides {
        let extent = if guide.percent { 100.0 } else { f64::from(if guide.vertical { doc.width } else { doc.height }) };
        if !guide.position.is_finite() || guide.position < 0.0 || guide.position > extent {
            return Err(invalid("Profil-Guides müssen innerhalb des Kompositionsformats liegen."));
        }
        result.push(Guide { vertical: guide.vertical, position: guide.position, percent: guide.percent });
    }
    Ok((doc, result))
}

fn target(s: &Session, params: &Value) -> Result<ItemId> {
    let comp = params["comp"].as_u64().map(ItemId).ok_or_else(|| invalid("Komposition ausdrücklich auswählen."))?;
    if s.state.active_comp != Some(comp) || s.project.comp(comp).is_none() {
        return Err(invalid("Die gewählte Komposition ist nicht mehr aktiv."));
    }
    Ok(comp)
}

fn inspect(s: &mut Session, params: &Value) -> Result<Value> {
    let comp = target(s, params)?;
    let target = s.project.comp(comp).ok_or(crate::EngineError::NoComp)?;
    let doc = if let Some(raw) = params.get("profile") {
        let profile: Profile = serde_json::from_value(raw.clone()).map_err(|_| invalid("Schutzbereichsprofil ist beschädigt oder nicht kompatibel."))?;
        if profile.version != 1
            || !label(&profile.name, 48)
            || !label(&profile.platform, 64)
            || !matches!(profile.usage.as_str(), "normal" | "ad")
            || !review_date(&profile.reviewed_on)
        {
            return Err(invalid("Profilname, Plattform, Beitragsart oder Prüfdatum sind ungültig."));
        }
        if profile.document.width != target.width || profile.document.height != target.height {
            return Err(invalid("Profil und Ziel benötigen exakt dasselbe Pixelformat. Keine automatische Skalierung."));
        }
        let raw_doc = &raw["document"];
        guides(raw_doc, false)?;
        raw_doc.clone()
    } else {
        let doc = document(target);
        guides(&doc, true)?;
        doc
    };
    Ok(json!({"comp":comp.0,"revision":s.revision,"document":doc}))
}

fn apply(s: &mut Session, params: &Value) -> Result<Value> {
    if params["expectedRevision"].as_u64() != Some(s.revision) || params["confirmAppend"] != true {
        return Err(invalid("Ziel ist veraltet oder das Ergänzen wurde nicht bestätigt. Neu auswählen."));
    }
    if params.get("profile").is_none() {
        return Err(invalid("Ein gespeichertes Profil ausdrücklich auswählen."));
    }
    let checked = inspect(s, params)?;
    let comp = target(s, params)?;
    let (_, added) = guides(&checked["document"], false)?;
    if s.project.comp(comp).ok_or(crate::EngineError::NoComp)?.guides.len() + added.len() > MAX_TARGET_GUIDES {
        return Err(invalid("Maximal 512 Guides in der Zielkomposition. Vorhandene Guides bleiben erhalten."));
    }
    let count = added.len();
    s.edit("Append Safe Area Profile", None, |project, _| {
        project.comp_mut(comp).ok_or(crate::EngineError::NoComp)?.guides.extend(added);
        Ok(())
    })?;
    Ok(json!({"comp":comp.0,"added":count}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("view.guideProfile", "Safe Area Profile", "{comp,profile?} → validated guide document and target revision", inspect),
        cmd!("view.applyGuideProfile", "Append Safe Area Profile", [], None, "{comp,profile,expectedRevision,confirmAppend:true}", super::always, apply),
    ]
}

#[cfg(test)]
mod tests;
