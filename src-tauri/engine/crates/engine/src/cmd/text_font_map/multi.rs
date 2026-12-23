//! Explicit target list + union style mapping, prepared completely before one edit.
use std::collections::BTreeSet;
use std::sync::atomic::Ordering;

use super::*;

const MAX_TARGETS: usize = 32;
const MAX_TOTAL_KEYS: usize = 1024;
const MAX_TOTAL_RECORDS: usize = 32_768;
const MAX_UNION_STYLES: usize = 64;

#[derive(Clone, Deserialize)]
#[serde(deny_unknown_fields)]
struct Choice {
    source: usize,
    // Required null is an explicit keep decision, never an implicit fallback.
    style: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct PlanRequest {
    targets: Vec<Target>,
    target_family: Option<String>,
    font_family_map: Option<Vec<Choice>>,
    expected_inventory: Option<Value>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct ApplyRequest {
    targets: Vec<Target>,
    target_family: String,
    font_family_map: Vec<Choice>,
    expected_plan: Value,
    confirm_font_change: bool,
}

struct Prepared {
    plan: Value,
    replacements: Vec<(u64, u64, u64, Property)>,
}

fn mapping(sources: &SourceStyles, family: &str, choices: &[Choice]) -> Result<(BTreeMap<(String, String), String>, Vec<Value>)> {
    let families = l8engine_text::families();
    let (_, target_styles) = families.iter().find(|(name, _)| name == family).ok_or_else(|| invalid("Zielfamilie ist nicht im aktuellen Fontinventar."))?;
    if sources.len() != choices.len() {
        return Err(invalid("Jeden Ausgangsschnitt zuordnen oder ausdrücklich beibehalten."));
    }
    let keys: Vec<_> = sources.keys().cloned().collect();
    let mut seen = BTreeSet::new();
    let mut result = BTreeMap::new();
    let mut faces = Vec::new();
    for choice in choices {
        let key = keys.get(choice.source).ok_or_else(|| invalid("Unbekannter Ausgangsschnitt."))?;
        if !seen.insert(choice.source) {
            return Err(invalid("Doppelte Schriftzuordnung."));
        }
        if choice.style.is_null() {
            continue;
        }
        let style =
            choice.style.as_str().filter(|style| target_styles.iter().any(|item| item == style)).ok_or_else(|| invalid("Zielschnitt fehlt. Kein Ersatz."))?;
        let resolved = l8engine_text::resolve(family, style);
        if resolved.missing || resolved.synth_bold || resolved.synth_italic || l8engine_text::fonts::face(resolved.face).font().is_none() {
            return Err(invalid("Gewählter Zielschnitt ist nicht ohne Ersatz lesbar."));
        }
        // Face IDs never change or get reused within the loaded font registry.
        faces.push(json!({"source":choice.source,"face":resolved.face,"instance":resolved.instance}));
        result.insert(key.clone(), style.to_string());
    }
    Ok((result, faces))
}

fn prepare(s: &mut Session, request: &PlanRequest) -> Result<Prepared> {
    if s.tracking_cancelled() {
        return Err(crate::EngineError::Cancelled);
    }
    if request.targets.is_empty() || request.targets.len() > MAX_TARGETS {
        return Err(invalid("1–32 Textebenenziele ausdrücklich auswählen."));
    }
    if request.target_family.is_some() != request.font_family_map.is_some() {
        return Err(invalid("Zielfamilie und vollständige Zuordnung zusammen angeben."));
    }
    let mut seen = BTreeSet::new();
    let mut sources = SourceStyles::new();
    let mut properties = Vec::new();
    let (mut keys, mut records) = (0, 0);
    for target in &request.targets {
        if !seen.insert((target.comp, target.layer)) {
            return Err(invalid("Jede Textebene nur einmal wählen."));
        }
        let comp_name = s.project.item(ItemId(target.comp)).map(|i| i.name.clone()).unwrap_or_else(|| format!("Komposition {}", target.comp));
        let layer_name = s
            .project
            .comp(ItemId(target.comp))
            .and_then(|c| c.layer(LayerId(target.layer)))
            .map(|l| l.name.clone())
            .unwrap_or_else(|| format!("Ebene {}", target.layer));
        let property = stored_source(s, target.comp, target.layer, target.prop).map_err(|error| invalid(format!("{comp_name} / {layer_name}: {error}")))?;
        let local = styles(property).map_err(|error| invalid(format!("{comp_name} / {layer_name}: {error}")))?;
        keys += property.keys.len();
        for (key, count) in &local {
            records += count;
            *sources.entry(key.clone()).or_default() += count;
        }
        if keys > MAX_TOTAL_KEYS || records > MAX_TOTAL_RECORDS || sources.len() > MAX_UNION_STYLES {
            return Err(invalid("Sammelwechsel: maximal 1024 Text-Keyframes, 32768 Stil-Einträge und 64 Ausgangsschnitte insgesamt."));
        }
        properties.push((target, property.clone(), local));
    }
    let inventory = super::super::text_edit::fonts(s, &json!({}))?;
    let available_families = l8engine_text::families();
    let mut plan = json!({"revision":s.revision,"targets":[],"sources":sources.iter().enumerate().map(|(id,((family,style),records))|
        json!({"id":id,"family":family,"style":style,"records":records,
            "available":available_families.iter().any(|(name,styles)|name==family && styles.contains(style)) && {
                let face=l8engine_text::resolve(family,style);
                !face.missing && !face.synth_bold && !face.synth_italic && l8engine_text::fonts::face(face.face).font().is_some()
            }})).collect::<Vec<_>>(),"families":inventory["families"]});
    let chosen = match (&request.target_family, &request.font_family_map) {
        (Some(family), Some(choices)) => {
            let (mapping, faces) = mapping(&sources, family, choices)?;
            plan["mapping"] = json!({"targetFamily":family,"fontFamilyMap":choices.iter().map(|c|json!({"source":c.source,"style":c.style})).collect::<Vec<_>>(),"faces":faces});
            Some((family, mapping))
        }
        _ => None,
    };
    let mut targets = Vec::new();
    let mut replacements = Vec::new();
    let mut changed_documents = 0;
    for (target, property, local) in properties {
        let item = s.project.item(ItemId(target.comp)).ok_or_else(|| invalid("Komposition fehlt."))?;
        let layer = s.project.comp(ItemId(target.comp)).and_then(|c| c.layer(LayerId(target.layer))).ok_or_else(|| invalid("Textebene fehlt."))?;
        let mut next = property.clone();
        let mut changed = 0;
        if let Some((family, mapping)) = &chosen {
            change(&mut next.value, family, mapping)?;
            changed += usize::from(next.value != property.value);
            for (key, old) in next.keys.iter_mut().zip(&property.keys) {
                change(&mut key.value, family, mapping)?;
                changed += usize::from(key.value != old.value);
            }
        }
        changed_documents += changed;
        let mut entry = json!({"comp":target.comp,"layer":target.layer,"prop":target.prop,"compName":item.name,"layerName":layer.name,
            "keys":property.keys.len(),"documents":property.keys.len()+1,"sources":sources.keys().enumerate().filter_map(|(id,key)|
                local.get(key).map(|records|json!({"source":id,"records":records}))).collect::<Vec<_>>()});
        if chosen.is_some() {
            entry["changedDocuments"] = json!(changed);
        }
        targets.push(entry);
        if next != property {
            replacements.push((target.comp, target.layer, target.prop, next));
        }
    }
    plan["targets"] = json!(targets);
    if chosen.is_some() {
        plan["changedDocuments"] = json!(changed_documents);
    }
    Ok(Prepared { plan, replacements })
}

pub(super) fn inspect(s: &mut Session, params: &Value) -> Result<Value> {
    let request: PlanRequest = serde_json::from_value(params.clone()).map_err(|_| invalid("Vollständige explizite Ziel-/Schriftwahl erforderlich."))?;
    let prepared = prepare(s, &request)?;
    if request.target_family.is_some() {
        let mut inventory = prepared.plan.clone();
        if let Some(plan) = inventory.as_object_mut() {
            plan.remove("mapping");
            plan.remove("changedDocuments");
        }
        for target in inventory["targets"].as_array_mut().into_iter().flatten() {
            if let Some(target) = target.as_object_mut() {
                target.remove("changedDocuments");
            }
        }
        if !request.expected_inventory.as_ref().is_some_and(|expected| crate::cmd::wire::equivalent(expected, &inventory)) {
            return Err(invalid("Quellübersicht oder Fontinventar veraltet. Dialog neu öffnen und Zuordnung erneut wählen."));
        }
    } else if request.expected_inventory.is_some() {
        return Err(invalid("Quellübersicht nur zusammen mit einer vollständigen Zuordnung angeben."));
    }
    Ok(prepared.plan)
}

pub(super) fn apply(s: &mut Session, params: &Value) -> Result<Value> {
    let request: ApplyRequest =
        serde_json::from_value(params.clone()).map_err(|_| invalid("Sammelwechsel benötigt Zielwahl, Zuordnung und vollständigen bestätigten Plan."))?;
    if !request.confirm_font_change {
        return Err(invalid("Gemeinsamen Schriftwechsel ausdrücklich bestätigen."));
    }
    let prepared = prepare(
        s,
        &PlanRequest {
            targets: request.targets,
            target_family: Some(request.target_family),
            font_family_map: Some(request.font_family_map),
            expected_inventory: None,
        },
    )?;
    if !crate::cmd::wire::equivalent(&prepared.plan, &request.expected_plan) {
        return Err(invalid("Schriftplan, Fontinventar oder Zielauswahl ist veraltet. Erneut prüfen."));
    }
    let changed = prepared.replacements.len();
    let flag = s.tracking_abort.clone();
    s.edit("Map Fonts Across Text Layers", None, |project, _| {
        for (comp, layer, prop, next) in prepared.replacements {
            if flag.as_ref().is_some_and(|flag| flag.load(Ordering::Relaxed)) {
                return Err(crate::EngineError::Cancelled);
            }
            let layer = super::super::layer_mut(project, ItemId(comp), LayerId(layer))?;
            let property = layer.props.prop_mut("text/sourceText").filter(|p| p.uid == prop).ok_or_else(|| invalid("Source Text existiert nicht mehr."))?;
            *property = next;
        }
        if flag.as_ref().is_some_and(|flag| flag.load(Ordering::Relaxed)) {
            return Err(crate::EngineError::Cancelled);
        }
        Ok(())
    })?;
    Ok(json!({"targets":prepared.plan["targets"].as_array().map_or(0,Vec::len),"changedTargets":changed,"changedDocuments":prepared.plan["changedDocuments"]}))
}

#[cfg(test)]
mod tests;
