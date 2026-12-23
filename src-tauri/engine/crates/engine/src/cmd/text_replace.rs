//! Explicit, literal replacement of static stored text through TextDoc's existing edit primitive.
use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::Ordering;

use l8engine_keyframe::{TextDoc, Value as KV};
use l8engine_project::{ItemId, Layer, LayerId, LayerSource, Property};
use serde::Deserialize;
use serde_json::{Value, json};

use super::{CommandSpec, bad};
use crate::{Result, Session, cmd, query};

mod wire;

const MAX_COMPS: usize = 32;
const MAX_LAYERS: usize = 2000;
const MAX_TEXT_LAYERS: usize = 128;
const MAX_DOCUMENT_BYTES: usize = 64_000;
const MAX_TOTAL_BYTES: usize = 256_000;
const MAX_MATCHES: usize = 200;
const MAX_INPUT_CHARS: usize = 256;

fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad("text.replaceMatches", message)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Search {
    comps: Vec<u64>,
    needle: String,
}

#[derive(Clone, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(deny_unknown_fields)]
struct Match {
    comp: u64,
    layer: u64,
    prop: u64,
    start: usize,
    end: usize,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Preview {
    comps: Vec<u64>,
    needle: String,
    selected: Vec<Match>,
    replacement: String,
    expected_search: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Apply {
    comps: Vec<u64>,
    needle: String,
    selected: Vec<Match>,
    replacement: String,
    expected_plan: Value,
    confirm_replace: bool,
}

fn input(text: &str, nonempty: bool) -> Result<()> {
    if (nonempty && text.is_empty()) || text.chars().count() > MAX_INPUT_CHARS || text.contains(['\r', '\n', '\0']) {
        return Err(invalid("Wörtlichen Text mit höchstens256 Zeichen ohne Zeilenumbruch/NUL angeben; Suchtext darf nicht leer sein."));
    }
    Ok(())
}

fn unsupported(layer: &Layer, property: &Property) -> Option<&'static str> {
    if layer.switches.locked {
        return Some("Ebene gesperrt");
    }
    if property.expr.is_some() {
        return Some("Source-Text-Expression; nicht ausgewertet");
    }
    if !property.keys.is_empty() {
        return Some("Animierter Source Text; alle Text-Keyframes ausgelassen");
    }
    if layer.props.group("text/animators").is_some_and(|a| !a.children.is_empty()) {
        return Some("Textanimatoren; Zeichenindizes nicht verändert");
    }
    let KV::Text(doc) = &property.value else {
        return Some("Unstrukturierter Legacytext");
    };
    if doc.runs.len() > 256 || doc.paragraphs.len() > 256 {
        return Some("Mehr als256 Stil-/Absatzeinträge");
    }
    let mut canonical = doc.clone();
    canonical.set_runs(doc.runs());
    canonical.set_paras(doc.paras());
    if canonical != *doc {
        return Some("Nicht kanonische Stil-/Absatzdaten; keine automatische Vereinfachung");
    }
    None
}

fn search(s: &mut Session, request: &Search) -> Result<Value> {
    if s.tracking_cancelled() {
        return Err(crate::EngineError::Cancelled);
    }
    if s.state.text_edit.is_some() {
        return Err(invalid("Aktive Textbearbeitung zuerst beenden."));
    }
    input(&request.needle, true)?;
    let mut seen = BTreeSet::new();
    if request.comps.is_empty() || request.comps.len() > MAX_COMPS || request.comps.iter().any(|id| !seen.insert(id)) {
        return Err(invalid("1–32 unterschiedliche Kompositionen ausdrücklich auswählen."));
    }
    let (mut layers, mut texts, mut bytes, mut total) = (0, 0, 0, 0);
    let (mut comps, mut targets, mut skipped) = (Vec::new(), Vec::new(), Vec::new());
    for id in &request.comps {
        let comp = s.project.comp(ItemId(*id)).ok_or_else(|| invalid(format!("Komposition {id} existiert nicht mehr.")))?;
        let name = &s.project.item(ItemId(*id)).ok_or_else(|| invalid("Komposition fehlt."))?.name;
        comps.push(json!({"id":id,"name":name}));
        layers += comp.layers.len();
        if layers > MAX_LAYERS {
            return Err(invalid("Suchumfang überschreitet2000 Ebenen. Kleinere Comp-Auswahl wählen."));
        }
        for layer in &comp.layers {
            if !matches!(layer.source, LayerSource::Text) {
                continue;
            }
            texts += 1;
            if texts > MAX_TEXT_LAYERS {
                return Err(invalid("Maximal128 Textebenen im Suchumfang."));
            }
            let property = layer.props.prop("text/sourceText").ok_or_else(|| invalid("Source Text fehlt."))?;
            if let KV::Text(doc) = &property.value {
                bytes += doc.text.len();
                if doc.text.len() > MAX_DOCUMENT_BYTES || bytes > MAX_TOTAL_BYTES {
                    return Err(invalid("Suchumfang: maximal64000 Textbytes je Ebene und256000 insgesamt."));
                }
            }
            if let Some(reason) = unsupported(layer, property) {
                skipped.push(json!({"comp":id,"compName":name,"layer":layer.id.0,"layerName":layer.name,"reason":reason}));
                continue;
            }
            let KV::Text(doc) = &property.value else {
                return Err(invalid("Textdokument fehlt."));
            };
            let mut hits = Vec::new();
            for (byte, matched) in doc.text.match_indices(&request.needle) {
                total += 1;
                if total > MAX_MATCHES {
                    return Err(invalid("Mehr als200 Treffer. Suchumfang eingrenzen; keine unvollständige Trefferliste."));
                }
                let start = doc.text[..byte].chars().count();
                let end = start + matched.chars().count();
                let mut pos = 0;
                let style = doc.runs().into_iter().find_map(|run| {
                    let a = pos;
                    pos += run.len;
                    (start >= a && end <= pos).then_some(run.style)
                });
                hits.push(json!({"start":start,"end":end,"supported":style.is_some(),"style":style,
                    "reason":if style.is_none() {Some("Treffer überschreitet Zeichenstilgrenze")} else {None}}));
            }
            if !hits.is_empty() {
                targets.push(json!({"comp":id,"compName":name,"layer":layer.id.0,"layerName":layer.name,"prop":property.uid,"before":doc,"hits":hits}));
            }
        }
    }
    Ok(json!({"revision":s.revision,"comps":comps,"needle":request.needle,"scannedLayers":layers,"textLayers":texts,"total":total,
        "targets":targets,"unsupported":skipped,"limits":{"comps":MAX_COMPS,"layers":MAX_LAYERS,"textLayers":MAX_TEXT_LAYERS,"documentBytes":MAX_DOCUMENT_BYTES,"totalBytes":MAX_TOTAL_BYTES,"matches":MAX_MATCHES,"inputChars":MAX_INPUT_CHARS}}))
}

fn inspect(s: &mut Session, params: &Value) -> Result<Value> {
    let request: Search = serde_json::from_value(params.clone()).map_err(|_| invalid("Explizite Comp-Auswahl und wörtlicher Suchtext erforderlich."))?;
    search(s, &request)
}

fn prepare(s: &mut Session, comps: Vec<u64>, needle: String, selected: Vec<Match>, replacement: String) -> Result<(Value, Vec<(Match, Box<TextDoc>)>)> {
    input(&replacement, false)?;
    let search = search(s, &Search { comps, needle })?;
    let mut seen = BTreeSet::new();
    if selected.is_empty() || selected.len() > MAX_MATCHES || selected.iter().any(|m| !seen.insert(m.clone())) {
        return Err(invalid("1–200 unterschiedliche Treffer ausdrücklich auswählen."));
    }
    let mut grouped: BTreeMap<(u64, u64, u64), Vec<Match>> = BTreeMap::new();
    for m in &selected {
        let target = search["targets"]
            .as_array()
            .and_then(|ts| ts.iter().find(|t| t["comp"] == m.comp && t["layer"] == m.layer && t["prop"] == m.prop))
            .ok_or_else(|| invalid("Gewähltes Textziel fehlt oder wird nicht unterstützt."))?;
        if !target["hits"].as_array().is_some_and(|hits| hits.iter().any(|h| h["start"] == m.start && h["end"] == m.end && h["supported"] == true)) {
            return Err(invalid("Gewählter Treffer fehlt, ist veraltet oder überschreitet eine Stilgrenze."));
        }
        grouped.entry((m.comp, m.layer, m.prop)).or_default().push(m.clone());
    }
    let (mut changes, mut replacements) = (Vec::new(), Vec::new());
    for ((comp, layer, prop), mut hits) in grouped {
        let property = s
            .project
            .comp(ItemId(comp))
            .and_then(|c| c.layer(LayerId(layer)))
            .and_then(|l| l.props.prop("text/sourceText"))
            .ok_or_else(|| invalid("Textziel fehlt."))?;
        let KV::Text(before) = &property.value else {
            return Err(invalid("Textdokument fehlt."));
        };
        let mut after = before.clone();
        hits.sort_by_key(|m| std::cmp::Reverse(m.start));
        // Reverse original character positions; inserted literals never become new matches.
        if replacement != search["needle"].as_str().unwrap_or_default() {
            for m in &hits {
                after.replace_range(m.start..m.end, &replacement, None);
            }
        }
        if after.text.len() > MAX_DOCUMENT_BYTES {
            return Err(invalid("Ergebnis überschreitet64000 Textbytes je Ebene."));
        }
        changes.push(json!({"comp":comp,"layer":layer,"prop":prop,"before":before,"after":after,"matches":hits.len()}));
        if after != *before {
            replacements.push((Match { comp, layer, prop, start: 0, end: 0 }, after));
        }
    }
    let selected: Vec<_> = selected.iter().map(|m| json!({"comp":m.comp,"layer":m.layer,"prop":m.prop,"start":m.start,"end":m.end})).collect();
    Ok((json!({"search":search,"selected":selected,"replacement":replacement,"changes":changes,"changedTargets":replacements.len()}), replacements))
}

fn preview(s: &mut Session, params: &Value) -> Result<Value> {
    let r: Preview = serde_json::from_value(params.clone()).map_err(|_| invalid("Quellübersicht, Trefferwahl und Ersetzung erforderlich."))?;
    let (plan, _) = prepare(s, r.comps, r.needle, r.selected, r.replacement)?;
    if !wire::equivalent(&plan["search"], &r.expected_search) {
        return Err(invalid("Suchübersicht veraltet. Erneut suchen und Treffer wählen."));
    }
    Ok(plan)
}

fn apply(s: &mut Session, params: &Value) -> Result<Value> {
    let r: Apply = serde_json::from_value(params.clone()).map_err(|_| invalid("Vollständiger bestätigter Ersetzungsplan erforderlich."))?;
    if !r.confirm_replace {
        return Err(invalid("Gemeinsame Ersetzung ausdrücklich bestätigen."));
    }
    let (plan, replacements) = prepare(s, r.comps, r.needle, r.selected, r.replacement)?;
    if !wire::equivalent(&plan, &r.expected_plan) {
        return Err(invalid("Ersetzungsplan veraltet. Erneut suchen und prüfen."));
    }
    let flag = s.tracking_abort.clone();
    s.edit("Replace Explicit Text Matches", None, |project, _| {
        for (target, doc) in replacements {
            if flag.as_ref().is_some_and(|flag| flag.load(Ordering::Relaxed)) {
                return Err(crate::EngineError::Cancelled);
            }
            let p = super::layer_mut(project, ItemId(target.comp), LayerId(target.layer))?
                .props
                .prop_mut("text/sourceText")
                .filter(|p| p.uid == target.prop)
                .ok_or_else(|| invalid("Textziel fehlt."))?;
            p.value = KV::Text(doc);
        }
        if flag.as_ref().is_some_and(|flag| flag.load(Ordering::Relaxed)) {
            return Err(crate::EngineError::Cancelled);
        }
        Ok(())
    })?;
    Ok(json!({"changedTargets":plan["changedTargets"],"selectedMatches":plan["selected"].as_array().map_or(0,Vec::len)}))
}

fn enabled(_: &Session) -> std::result::Result<(), String> {
    Ok(())
}
pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "text.searchContent",
            "Find Text in Explicit Compositions",
            "{comps: [id],needle} → complete bounded static stored text search; case-sensitive, non-overlapping literal matches",
            inspect
        ),
        query!(
            "text.replacePlan",
            "Preview Explicit Text Replacement",
            "{comps: [id],needle,selected: [{comp,layer,prop,start,end}],replacement,expectedSearch} → complete before/after documents; read-only",
            preview
        ),
        cmd!(
            "text.replaceMatches",
            "Replace Explicit Text Matches",
            [],
            None,
            "{comps: [id],needle,selected: [{comp,layer,prop,start,end}],replacement,expectedPlan,confirmReplace}",
            enabled,
            apply
        ),
    ]
}

#[cfg(test)]
mod tests;
