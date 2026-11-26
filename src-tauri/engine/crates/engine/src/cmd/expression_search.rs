//! Literal search of stored expression text. Never evaluates expressions or edits the project.
use super::{CommandSpec, bad, str_p};
use crate::{Result, Session, query};
use serde_json::{Value, json};
use std::ops::Range;

const RESULT_LIMIT: usize = 200;
const QUERY_LIMIT: usize = 256;
const EXCERPT_LIMIT: usize = 160;
const LEADING_CONTEXT: usize = 16;

fn original_range(text: &str, lowercase: Range<usize>) -> Range<usize> {
    if text.is_ascii() {
        return lowercase;
    }
    // Lowercasing can expand one source character, for example İ into i and a combining dot.
    let mut offset = 0;
    let mut start = None;
    for (index, ch) in text.char_indices() {
        offset += ch.to_lowercase().map(char::len_utf8).sum::<usize>();
        if offset > lowercase.start {
            start.get_or_insert(index);
        }
        if offset >= lowercase.end {
            return start.unwrap_or(index)..index + ch.len_utf8();
        }
    }
    text.len()..text.len()
}

fn match_excerpt(text: &str, lowercase: Range<usize>) -> (usize, String, [usize; 2]) {
    let matched = original_range(text, lowercase);
    let (before, after) = text.split_at(matched.start);
    let line_number = 1 + before.bytes().filter(|&byte| byte == b'\n').count();
    let preceding = before.rsplit('\n').next().unwrap_or_default();
    let start = preceding.char_indices().rev().nth(LEADING_CONTEXT - 1).map_or(0, |(index, _)| index);
    let mut excerpt = String::new();
    if start > 0 {
        excerpt.push('…');
    }
    excerpt.push_str(&preceding[start..]);
    let tail = after.lines().next().unwrap_or_default();
    let mut rest = tail.chars();
    // The web editor slices the preview with JavaScript UTF-16 offsets.
    let highlight_start = excerpt.encode_utf16().count();
    let highlight_len = tail[..matched.len().min(tail.len())].encode_utf16().count();
    let remaining = EXCERPT_LIMIT - excerpt.chars().count();
    excerpt.extend(rest.by_ref().take(remaining));
    let truncated = rest.next().is_some();
    if truncated {
        excerpt.pop();
        excerpt.push('…');
    }
    let highlight_end = (highlight_start + highlight_len).min(excerpt.encode_utf16().count() - usize::from(truncated));
    (line_number, excerpt, [highlight_start, highlight_end])
}

fn search(s: &mut Session, p: &Value) -> Result<Value> {
    let query = str_p(p, "query").ok_or_else(|| bad("expr.search", "missing query"))?.trim();
    if query.chars().count() > QUERY_LIMIT {
        return Err(bad("expr.search", "query is longer than 256 characters"));
    }
    let mut matches = Vec::new();
    let mut total = 0usize;
    if !query.is_empty() {
        let needle = query.to_lowercase();
        for (cid, comp) in s.project.comps() {
            let comp_name = s.project.item(*cid).map(|item| item.name.as_str()).unwrap_or("");
            for layer in &comp.layers {
                layer.props.walk("", &mut |_, property| {
                    let Some(expression) = &property.expr else { return };
                    let Some(offset) = expression.text.to_lowercase().find(&needle) else { return };
                    total += 1;
                    if matches.len() >= RESULT_LIMIT {
                        return;
                    }
                    let Some(path) = super::query::property_path(&layer.props, property.uid) else { return };
                    let (line, excerpt, range) = match_excerpt(&expression.text, offset..offset + needle.len());
                    matches.push(json!({"comp":cid.0,"compName":comp_name,"layer":layer.id.0,"layerName":layer.name,
                        "prop":property.uid,"path":path,"name":property.name,"enabled":expression.enabled,"line":line,"excerpt":excerpt,"matchRange":range}));
                });
            }
        }
    }
    Ok(json!({"revision":s.revision,"query":query,"total":total,"matches":matches}))
}

fn reveal(s: &mut Session, p: &Value) -> Result<Value> {
    const CMD: &str = "expr.reveal";
    if p.get("revision").and_then(Value::as_u64) != Some(s.revision) {
        return Err(bad(CMD, "expression search is outdated; search again"));
    }
    let cid = p.get("comp").and_then(Value::as_u64).ok_or_else(|| bad(CMD, "missing comp"))?;
    let lid = p.get("layer").and_then(Value::as_u64).ok_or_else(|| bad(CMD, "missing layer"))?;
    let uid = p.get("prop").and_then(Value::as_u64).ok_or_else(|| bad(CMD, "missing prop"))?;
    let path = str_p(p, "path").ok_or_else(|| bad(CMD, "missing path"))?;
    let layer = s
        .project
        .comp(l8engine_project::ItemId(cid))
        .and_then(|comp| comp.layer(l8engine_project::LayerId(lid)))
        .ok_or_else(|| bad(CMD, "expression target no longer exists"))?;
    let property = layer.props.find(uid).filter(|property| property.expr.is_some()).ok_or_else(|| bad(CMD, "expression property no longer exists"))?;
    if super::query::property_path(&layer.props, property.uid).as_deref() != Some(path) {
        return Err(bad(CMD, "expression property path has changed"));
    }
    if path.split('/').count() > super::query::DEFAULT_LAYER_TREE_DEPTH {
        return Err(bad(CMD, "expression target is deeper than the current Inspector supports"));
    }
    // Validate the whole target before any navigation; reuse the existing UI commands.
    s.execute("comp.open", json!({"comp":cid}))?;
    s.execute("layer.select", json!({"comp":cid,"layers":[lid]}))?;
    s.execute("prop.select", json!({"comp":cid,"layer":lid,"path":path,"selectKeys":false}))?;
    Ok(json!({"comp":cid,"layer":lid,"prop":uid,"path":path}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("expr.search", "Search Expression Text", "{query} → revision, query, total, matches (first 200; case-insensitive literal text)", search),
        query!(
            "expr.reveal",
            "Reveal Expression Search Result",
            "{revision, comp, layer, prop, path} → validates result then uses existing navigation",
            reveal
        ),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session() -> Session {
        let mut s = Session::default();
        for name in ["First", "Second"] {
            s.execute("comp.new", json!({"name":name,"width":320,"height":180,"duration":5})).unwrap();
            s.execute("layer.newSolid", json!({"name":"Shared name"})).unwrap();
            s.execute("prop.setExpression", json!({"path":"transform/opacity","expression":"time + 1; // Grüße [needle]","enabled":name=="First"})).unwrap();
        }
        s
    }

    #[test]
    fn search_reads_stored_text_project_wide_without_evaluation_or_state_changes() {
        let mut s = session();
        let before = s.project.to_json();
        let state = serde_json::to_value(&s.state).unwrap();
        let history = s.history.undo.len();
        let revision = s.revision;
        s.expr_check = Some(|_| panic!("search must not diagnose or compile expressions"));
        let result = s.execute("expr.search", json!({"query":" [NEEDLE] "})).unwrap();
        assert_eq!(result["query"], "[NEEDLE]");
        assert_eq!(result["total"], 2);
        assert_eq!(result["matches"][0]["compName"], "First");
        assert_eq!(result["matches"][1]["compName"], "Second");
        assert_eq!(result["matches"][1]["enabled"], false);
        assert_eq!(result["matches"][0]["path"], "transform/opacity");
        for query in ["", "  ", "absent", "[needle].*"] {
            assert_eq!(s.execute("expr.search", json!({"query":query})).unwrap()["total"], 0);
        }
        for params in [json!({}), json!({"query":7}), json!({"query":"ß".repeat(257)})] {
            assert!(s.execute("expr.search", params).is_err());
        }
        assert!(s.execute("expr.search", json!({"query":"x".repeat(257)})).is_err());
        assert!(s.execute("expr.search", json!({"query":42})).is_err());
        assert_eq!(s.project.to_json(), before);
        assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
        assert_eq!(s.history.undo.len(), history);
        assert_eq!(s.revision, revision);
    }

    #[test]
    fn search_returns_the_first_matching_line_and_a_bounded_original_text_preview() {
        let mut s = session();
        let prefix = "a".repeat(EXCERPT_LIMIT * 2);
        let suffix = "z".repeat(EXCERPT_LIMIT);
        let expression = format!("// unrelated İ\r\n// {prefix}😀İ NEEDLE{suffix}\n// needle again");
        s.execute("prop.setExpression", json!({"path":"transform/opacity","expression":expression})).unwrap();
        let result = s.execute("expr.search", json!({"query":"i\u{307} needle"})).unwrap();
        let hit = &result["matches"][0];
        let excerpt = hit["excerpt"].as_str().unwrap();
        assert_eq!(hit["line"], 2);
        assert!(excerpt.starts_with('…') && excerpt.ends_with('…'));
        assert_eq!(excerpt.chars().count(), EXCERPT_LIMIT);
        let range = hit["matchRange"].as_array().unwrap();
        let utf16: Vec<_> = excerpt.encode_utf16().collect();
        let highlighted = &utf16[range[0].as_u64().unwrap() as usize..range[1].as_u64().unwrap() as usize];
        assert_eq!(String::from_utf16(highlighted).unwrap(), "İ NEEDLE");
    }

    #[test]
    fn multiline_and_oversized_matches_highlight_only_the_visible_text() {
        let text = "// preface\r\n  𝄞ab\r\ncd\n";
        let needle = "ab\r\ncd";
        let offset = text.to_lowercase().find(needle).unwrap();
        assert_eq!(match_excerpt(text, offset..offset + needle.len()), (2, "  𝄞ab".into(), [4, 6]));

        let long = "x".repeat(QUERY_LIMIT);
        let (_, excerpt, range) = match_excerpt(&long, 0..long.len());
        assert!(excerpt.ends_with('…'));
        assert_eq!(range, [0, EXCERPT_LIMIT - 1]);
    }

    #[test]
    fn reveal_validates_then_uses_exact_existing_navigation_without_editing_content() {
        let mut s = session();
        for _ in 0..2 {
            s.execute("effect.apply", json!({"effect":"Slider Control"})).unwrap();
        }
        s.execute("prop.setExpression", json!({"path":"effects/#2/slider","expression":"// unique needle"})).unwrap();
        let result = s.execute("expr.search", json!({"query":"unique needle"})).unwrap();
        let mut target = result["matches"][0].clone();
        assert_eq!(target["path"], "effects/#2/slider");
        target["revision"] = result["revision"].clone();
        let before = s.project.to_json();
        let history = s.history.undo.len();
        let dirty = s.is_dirty();
        let first_comp = s.project.comps().next().unwrap().0.0;
        s.execute("comp.open", json!({"comp":first_comp})).unwrap();
        s.execute("expr.reveal", target.clone()).unwrap();
        assert_eq!(s.state.active_comp.unwrap().0, target["comp"].as_u64().unwrap());
        assert_eq!(s.state.selected_layers[0].0, target["layer"].as_u64().unwrap());
        assert_eq!(s.state.selected_props[0].1, target["prop"].as_u64().unwrap());
        assert!(s.state.selected_keys.is_empty());
        fn contains_target(node: &Value, target: &Value) -> bool {
            if node["uid"] == target["prop"] {
                return node["path"] == target["path"];
            }
            node["children"].as_array().is_some_and(|children| children.iter().any(|child| contains_target(child, target)))
        }
        let tree = s.execute("layer.tree", json!({"comp":target["comp"],"layer":target["layer"]})).unwrap();
        assert!(contains_target(&tree["properties"], &target));
        assert_eq!(s.project.to_json(), before);
        assert_eq!(s.history.undo.len(), history);
        assert_eq!(s.is_dirty(), dirty);
        for field in ["path", "layer", "prop", "comp"] {
            let state = serde_json::to_value(&s.state).unwrap();
            let mut invalid = target.clone();
            invalid[field] = if field == "path" { json!("effects/ec.control.slider/slider") } else { json!(999999) };
            assert!(s.execute("expr.reveal", invalid).is_err());
            assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
        }
    }

    #[test]
    fn edits_and_replacement_projects_invalidate_old_results_even_with_reused_ids() {
        let mut s = session();
        let result = s.execute("expr.search", json!({"query":"needle"})).unwrap();
        let mut target = result["matches"][0].clone();
        target["revision"] = result["revision"].clone();
        s.execute("prop.setExpression", json!({"path":"transform/opacity","expression":"replacement"})).unwrap();
        let state = serde_json::to_value(&s.state).unwrap();
        assert!(s.execute("expr.reveal", target.clone()).is_err());
        assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
        s.execute("edit.clear", json!({"comp":target["comp"],"layers":[target["layer"]]})).unwrap();
        let mut deleted = target.clone();
        deleted["revision"] = json!(s.revision);
        let state = serde_json::to_value(&s.state).unwrap();
        assert!(s.execute("expr.reveal", deleted).unwrap_err().to_string().contains("no longer exists"));
        assert_eq!(serde_json::to_value(&s.state).unwrap(), state);
        s.execute("file.newProject", json!({})).unwrap();
        s.execute("comp.new", json!({"name":"First","width":320,"height":180,"duration":5})).unwrap();
        s.execute("layer.newSolid", json!({"name":"Shared name"})).unwrap();
        s.execute("prop.setExpression", json!({"path":"transform/opacity","expression":"needle"})).unwrap();
        assert!(s.execute("expr.reveal", target).is_err());
    }

    #[test]
    fn search_limits_payload_but_reports_total() {
        let mut s = Session::default();
        s.execute("comp.new", json!({"name":"Many","width":32,"height":18,"duration":1})).unwrap();
        for _ in 0..201 {
            s.execute("layer.newSolid", json!({})).unwrap();
            s.execute("prop.setExpression", json!({"path":"transform/opacity","expression":"// needle"})).unwrap();
        }
        let result = s.execute("expr.search", json!({"query":"needle"})).unwrap();
        assert_eq!(result["total"], 201);
        assert_eq!(result["matches"].as_array().unwrap().len(), RESULT_LIMIT);
    }
}
