//! Explicit font-family mapping over one selected Source Text property's stored documents.
//! Use real font inventory, never the renderer's nearest-style/fallback resolution as a choice.
use std::collections::BTreeMap;

use l8engine_keyframe::{TextDoc, Value as KV};
use l8engine_project::{ItemId, LayerId, LayerSource, Property};
use serde::Deserialize;
use serde_json::{Value, json};

use super::{CommandSpec, bad};
use crate::{Result, Session, query};

mod multi;

const COMMAND: &str = "text.fontFamilyPlan";
const MAX_KEYS: usize = 200;
const MAX_STYLES: usize = 32;
const MAX_RECORDS: usize = 4096;
type SourceStyles = BTreeMap<(String, String), usize>;

fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad(COMMAND, message)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Target {
    comp: u64,
    layer: u64,
    prop: u64,
}

fn source(s: &Session, comp: u64, layer: u64, prop: u64) -> Result<&Property> {
    if s.state.active_comp != Some(ItemId(comp)) || s.state.selected_layers.as_slice() != [LayerId(layer)] {
        return Err(invalid("Genau eine aktive Textebene ausdrücklich auswählen."));
    }
    stored_source(s, comp, layer, prop)
}

/// Stored-document validation shared by explicit single and multi-target edits.
fn stored_source(s: &Session, comp: u64, layer: u64, prop: u64) -> Result<&Property> {
    if s.state.text_edit.is_some() {
        return Err(invalid("Aktive Textbearbeitung zuerst beenden."));
    }
    let layer = s.project.comp(ItemId(comp)).and_then(|c| c.layer(LayerId(layer))).ok_or_else(|| invalid("Textebene existiert nicht mehr."))?;
    if !matches!(layer.source, LayerSource::Text) || layer.switches.locked {
        return Err(invalid("Eine entsperrte Textebene auswählen."));
    }
    let property = layer.props.prop("text/sourceText").filter(|p| p.uid == prop).ok_or_else(|| invalid("Source Text ist nicht mehr aktuell."))?;
    if property.expr.is_some() {
        return Err(invalid("Source Text mit Expression wird in diesem Familienwechsel nicht verändert."));
    }
    if property.keys.len() > MAX_KEYS {
        return Err(invalid("Dieser Familienwechsel unterstützt maximal 200 Text-Keyframes."));
    }
    Ok(property)
}

fn document(value: &KV) -> Result<&TextDoc> {
    match value {
        KV::Text(doc) => Ok(doc),
        _ => Err(invalid("Alle gespeicherten Textstände müssen strukturierte Textdokumente sein. Keine automatische Legacy-Konvertierung.")),
    }
}

fn styles(property: &Property) -> Result<SourceStyles> {
    let mut styles = SourceStyles::new();
    let mut records = 0;
    for value in std::iter::once(&property.value).chain(property.keys.iter().map(|key| &key.value)) {
        let doc = document(value)?;
        if !doc.variations.is_empty() || doc.runs.iter().any(|run| !run.style.variations.is_empty()) {
            return Err(invalid("Eigene variable Fontachsen zuerst separat prüfen. Sie werden nicht auf eine andere Familie übertragen."));
        }
        // Keep raw runs (including dormant/zero-length records), rather than normalizing
        // them through apply_style_all, which can merge runs and rewrite base formatting.
        for (family, style) in std::iter::once((&doc.font, &doc.style)).chain(doc.runs.iter().map(|run| (&run.style.font, &run.style.style))) {
            records += 1;
            if records > MAX_RECORDS {
                return Err(invalid("Zu viele gespeicherte Textstil-Einträge (maximal 4096)."));
            }
            *styles.entry((family.clone(), style.clone())).or_default() += 1;
            if styles.len() > MAX_STYLES {
                return Err(invalid("Maximal 32 unterschiedliche Ausgangsschnitte unterstützt."));
            }
        }
    }
    Ok(styles)
}

fn inspect(s: &mut Session, params: &Value) -> Result<Value> {
    if params.get("targets").is_some() {
        return multi::inspect(s, params);
    }
    let target: Target = serde_json::from_value(params.clone()).map_err(|_| invalid("Komposition, Ebene und Source-Text-Eigenschaft ausdrücklich angeben."))?;
    let property = source(s, target.comp, target.layer, target.prop)?;
    let sources: Vec<Value> = styles(property)?
        .into_iter()
        .enumerate()
        .map(|(id, ((family, style), records))| json!({"id":id,"family":family,"style":style,"records":records}))
        .collect();
    let keys = property.keys.len();
    let inventory = super::text_edit::fonts(s, &json!({}))?;
    Ok(json!({"comp":target.comp,"layer":target.layer,"prop":target.prop,"revision":s.revision,
        "keys":keys,"documents":keys+1,"sources":sources,"families":inventory["families"]}))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Mapping {
    source: usize,
    style: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Apply {
    comp: u64,
    layer: u64,
    prop: u64,
    expected_revision: u64,
    target_family: String,
    font_family_map: Vec<Mapping>,
    confirm_font_change: bool,
}

fn change(value: &mut KV, family: &str, mapping: &BTreeMap<(String, String), String>) -> Result<()> {
    let KV::Text(doc) = value else {
        return Err(invalid("Textdokument wurde ersetzt."));
    };
    if let Some(style) = mapping.get(&(doc.font.clone(), doc.style.clone())) {
        doc.font = family.into();
        doc.style = style.clone();
    }
    for run in &mut doc.runs {
        if let Some(style) = mapping.get(&(run.style.font.clone(), run.style.style.clone())) {
            run.style.font = family.into();
            run.style.style = style.clone();
        }
    }
    Ok(())
}

/// Strict opt-in branch of the existing layer.setText command. No preferences are written.
pub(super) fn apply(s: &mut Session, params: &Value) -> Result<Value> {
    if params.get("targets").is_some() {
        return multi::apply(s, params);
    }
    let request: Apply =
        serde_json::from_value(params.clone()).map_err(|_| invalid("Unvollständige Schriftzuordnung oder zusätzliche Textattribute. Neu prüfen."))?;
    if !request.confirm_font_change || request.expected_revision != s.revision {
        return Err(invalid("Auswahl ist veraltet oder der Familienwechsel wurde nicht bestätigt."));
    }
    let property = source(s, request.comp, request.layer, request.prop)?;
    let sources = styles(property)?;
    let families = l8engine_text::families();
    let (_, target_styles) =
        families.iter().find(|(family, _)| family == &request.target_family).ok_or_else(|| invalid("Zielfamilie ist nicht im aktuellen Fontinventar."))?;
    if request.font_family_map.len() != sources.len() {
        return Err(invalid("Jeden Ausgangsschnitt ausdrücklich zuordnen."));
    }
    let source_keys: Vec<_> = sources.keys().cloned().collect();
    let mut mapping = BTreeMap::new();
    for choice in &request.font_family_map {
        let key = source_keys.get(choice.source).ok_or_else(|| invalid("Unbekannter Ausgangsschnitt."))?;
        if mapping.contains_key(key) || !target_styles.contains(&choice.style) {
            return Err(invalid("Doppelte Zuordnung oder fehlender Zielschnitt. Kein synthetischer Ersatz."));
        }
        let resolved = l8engine_text::resolve(&request.target_family, &choice.style);
        if resolved.missing || resolved.synth_bold || resolved.synth_italic || l8engine_text::fonts::face(resolved.face).font().is_none() {
            return Err(invalid("Zielschnitt ist nicht ohne Ersatz lesbar."));
        }
        mapping.insert(key.clone(), choice.style.clone());
    }
    let mut next = property.clone();
    change(&mut next.value, &request.target_family, &mapping)?;
    for key in &mut next.keys {
        change(&mut key.value, &request.target_family, &mapping)?;
    }
    if next == *property {
        return Err(invalid("Diese Zuordnung ändert keine gespeicherte Schrift."));
    }
    let documents = next.keys.len() + 1;
    s.edit("Map Text Font Family", None, |project, _| {
        let layer = super::layer_mut(project, ItemId(request.comp), LayerId(request.layer))?;
        let property = layer.props.find_mut(request.prop).ok_or_else(|| invalid("Source Text existiert nicht mehr."))?;
        *property = next;
        Ok(())
    })?;
    Ok(json!({"comp":request.comp,"layer":request.layer,"documents":documents}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![query!(
        "text.fontFamilyPlan",
        "Font Family Mapping",
        "{comp?,layer?,prop?,targets?: [{comp,layer,prop}],targetFamily?,fontFamilyMap?: [{source,style|null}],expectedInventory?} → stored source styles, current revision and real font inventory",
        inspect
    )]
}

#[cfg(test)]
mod tests;
