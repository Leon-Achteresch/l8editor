use l8engine_geom::Vec2;
use l8engine_keyframe::Value as KV;
use l8engine_project::{Comp, ItemId, Layer, LayerId};
use serde_json::{Value, json};

use super::{CommandSpec, bad, comp_id, has_comp, layers_p, str_p, unlocked};
use crate::cmd::app_more::grouped;
use crate::{EngineError, Result, Session, cmd};

const CMD: &str = "text.captionStyle";
const CAPTION_NAME: &str = "Untertitel ";
const FILL_AND_STROKE: &str = "text/moreOptions/fillStroke";
const ALL_FILLS_OVER_STROKES: u32 = 1;
const SHADOW: &str = "dropShadow";
const BOX_HEIGHT: f64 = 0.2;

struct Look {
    fill: &'static str,
    stroke: Option<(&'static str, f64)>,
    caps: bool,
    bold: bool,
    shadow: bool,
    grow: f64,
}

fn look(name: &str) -> Option<Look> {
    let plain = Look { fill: "#ffffff", stroke: None, caps: false, bold: false, shadow: false, grow: 1.0 };
    Some(match name {
        "clean" => Look { shadow: true, ..plain },
        "outline" => Look { stroke: Some(("#000000", 0.12)), bold: true, ..plain },
        "bubble" => Look { stroke: Some(("#000000", 0.45)), bold: true, ..plain },
        "yellow" => Look { fill: "#ffd60a", stroke: Some(("#000000", 0.12)), bold: true, ..plain },
        "loud" => Look { stroke: Some(("#000000", 0.16)), caps: true, bold: true, grow: 1.4, ..plain },
        _ => return None,
    })
}

fn is_caption(layer: &Layer) -> bool {
    layer.name.starts_with(CAPTION_NAME) && layer.props.prop("text/sourceText").is_some()
}

fn text_box(s: &Session, cid: ItemId, comp: &Comp, layer: &Layer, position: &str) -> Option<[f64; 4]> {
    let KV::Text(doc) = &layer.props.prop("text/sourceText")?.value else { return None };
    let ([width, height], [left, _]) = (doc.box_size?, doc.box_pos);
    let to_frame = l8engine_render::EvalCtx::new(&s.project, cid, comp, layer.in_point).layer_to_comp(layer).0;
    let scale = to_frame.apply_vec(Vec2 { x: 0.0, y: 1.0 }).y.abs();
    if scale < 1e-6 {
        return None;
    }
    let frame = f64::from(comp.height);
    let height = (height * scale).max(frame * BOX_HEIGHT).min(frame);
    let top = match position {
        "top" => frame * 0.08,
        "middle" => (frame - height) / 2.0,
        _ => (frame * 0.7).min(frame - height),
    };
    let center = to_frame.apply(Vec2 { x: left + width / 2.0, y: 0.0 }).x;
    Some([left, to_frame.inverse()?.apply(Vec2 { x: center, y: top }).y, width, height / scale])
}

fn free_text_position(comp: &Comp, layer: &Layer, position: &str) -> Option<[f64; 3]> {
    let KV::Text(doc) = &layer.props.prop("text/sourceText")?.value else { return None };
    let place = layer.props.prop("transform/position").filter(|place| place.keys.is_empty() && !place.has_expression())?;
    if doc.box_size.is_some() || layer.parent.is_some() {
        return None;
    }
    let share = match position {
        "top" => 0.14,
        "middle" => 0.52,
        _ => 0.86,
    };
    let [x, _, z] = place.value.as_vec3();
    Some([x, f64::from(comp.height) * share, z])
}

fn apply(s: &mut Session, p: &Value) -> Result<Value> {
    let cid = comp_id(s, p)?;
    let comp = s.project.comp(cid).ok_or(EngineError::NoComp)?.clone();
    let style = str_p(p, "style").map(|name| look(name).ok_or_else(|| bad(CMD, format!("unknown style `{name}`")))).transpose()?;
    let size = match str_p(p, "size") {
        None => None,
        Some("small") => Some(0.04),
        Some("medium") => Some(0.05),
        Some("large") => Some(0.07),
        Some(other) => return Err(bad(CMD, format!("size: small|medium|large, got `{other}`"))),
    };
    let position = str_p(p, "position").map(str::to_string);
    if position.as_deref().is_some_and(|name| !matches!(name, "bottom" | "middle" | "top")) {
        return Err(bad(CMD, "position: bottom|middle|top"));
    }
    if style.is_none() && size.is_none() && position.is_none() {
        return Err(bad(CMD, "give a style, size or position"));
    }
    let wanted: Vec<LayerId> =
        if p.get("layers").is_some() { layers_p(s, p)?.1 } else { comp.layers.iter().filter(|layer| is_caption(layer)).map(|layer| layer.id).collect() };
    let texts: Vec<LayerId> = wanted.into_iter().filter(|id| comp.layer(*id).is_some_and(|layer| layer.props.prop("text/sourceText").is_some())).collect();
    if texts.is_empty() {
        return Err(bad(CMD, "there are no captions"));
    }
    let texts = unlocked(s, cid, texts, CMD)?;
    let short = f64::from(comp.width.min(comp.height));
    grouped(s, "Caption Style", |s| {
        for id in &texts {
            let Some(layer) = comp.layer(*id) else { continue };
            let current = match layer.props.prop("text/sourceText").map(|text| &text.value) {
                Some(KV::Text(doc)) => doc.size,
                _ => short * 0.05,
            };
            let base = size.map_or(current, |part| short * part * style.as_ref().map_or(1.0, |look| look.grow));
            let mut params = json!({"comp": cid.0, "layer": id.0});
            if size.is_some() {
                params["size"] = json!(base);
            }
            if let Some(look) = &style {
                params["fill"] = json!(look.fill);
                params["applyFill"] = json!(true);
                params["applyStroke"] = json!(look.stroke.is_some());
                params["strokeOverFill"] = json!(false);
                params["lineJoin"] = json!("round");
                params["fauxBold"] = json!(look.bold);
                params["allCaps"] = json!(look.caps);
                if let Some((color, width)) = look.stroke {
                    params["stroke"] = json!(color);
                    params["strokeWidth"] = json!(base * width);
                }
            }
            if let Some(area) = position.as_deref().and_then(|position| text_box(s, cid, &comp, layer, position)) {
                params["box"] = json!(area);
            }
            s.execute("layer.setText", params)?;
            if let Some(place) = position.as_deref().and_then(|position| free_text_position(&comp, layer, position)) {
                s.execute("prop.set", json!({"comp": cid.0, "layer": id.0, "path": "transform/position", "value": place}))?;
            }
            if style.is_some() && layer.props.prop(FILL_AND_STROKE).is_some() {
                s.execute("prop.set", json!({"comp": cid.0, "layer": id.0, "path": FILL_AND_STROKE, "value": ALL_FILLS_OVER_STROKES}))?;
            }
            if let Some(look) = &style {
                let has_shadow = layer.layer_styles().is_some_and(|styles| styles.groups().any(|group| group.match_id == SHADOW));
                if look.shadow && !has_shadow {
                    s.execute("layer.style.add", json!({"comp": cid.0, "layers": [id.0], "style": SHADOW}))?;
                } else if !look.shadow && has_shadow {
                    s.execute("layer.style.remove", json!({"comp": cid.0, "layer": id.0, "style": SHADOW}))?;
                }
            }
        }
        Ok(json!({"captions": texts.len()}))
    })
}

pub fn specs() -> Vec<CommandSpec> {
    vec![cmd!(
        "text.captionStyle",
        "Style Captions",
        [],
        None,
        "{comp?, style?: clean|outline|bubble|yellow|loud, size?: small|medium|large, position?: bottom|middle|top, layers?: text layers (default every imported subtitle)}",
        has_comp,
        apply
    )]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session() -> (Session, Vec<u64>) {
        let mut s = Session::default();
        s.execute_checked("comp.new", json!({"width": 1080, "height": 1920, "duration": 10, "frameRate": 30})).unwrap();
        let mut caption = |name: &str| {
            s.execute_checked("layer.newText", json!({"text": "Hallo", "name": name, "box": [108, 1344, 864, 384], "size": 72})).unwrap()["layer"]
                .as_u64()
                .unwrap()
        };
        let ids = vec![caption("Untertitel 1"), caption("Untertitel 2"), caption("Titel")];
        (s, ids)
    }

    fn doc(s: &Session, id: u64) -> l8engine_keyframe::TextDoc {
        let comp = s.active_comp().unwrap();
        match &comp.layer(LayerId(id)).unwrap().props.prop("text/sourceText").unwrap().value {
            KV::Text(doc) => (**doc).clone(),
            other => panic!("{other:?}"),
        }
    }

    fn top_in_frame(s: &Session, id: u64) -> f64 {
        let (cid, comp) = (s.active_comp_id().unwrap(), s.active_comp().unwrap());
        let layer = comp.layer(LayerId(id)).unwrap();
        let to_frame = l8engine_render::EvalCtx::new(&s.project, cid, comp, layer.in_point).layer_to_comp(layer).0;
        to_frame.apply(Vec2::from(doc(s, id).box_pos)).y
    }

    #[test]
    fn position_holds_for_scaled_boxes_and_free_text() {
        let (mut s, ids) = session();
        s.execute_checked("prop.set", json!({"layer": ids[0], "path": "transform/scale", "value": [50, 50, 100]})).unwrap();
        for (position, top) in [("top", 153.6), ("bottom", 1344.0)] {
            s.execute_checked(CMD, json!({"position": position})).unwrap();
            for id in &ids[..2] {
                assert!((top_in_frame(&s, *id) - top).abs() < 1e-6, "{position}: {}", top_in_frame(&s, *id));
            }
        }
        let free = s.execute_checked("layer.newText", json!({"text": "Frei", "size": 72})).unwrap()["layer"].as_u64().unwrap();
        s.execute_checked(CMD, json!({"layers": [free], "position": "bottom"})).unwrap();
        let place = s.active_comp().unwrap().layer(LayerId(free)).unwrap().props.prop("transform/position").unwrap().value.as_vec3();
        assert!((place[1] - 1920.0 * 0.86).abs() < 1e-6, "{place:?}");
    }

    #[test]
    fn styles_every_caption_at_once_and_leaves_titles_alone() {
        let (mut s, ids) = session();
        let before = s.project.clone();
        assert_eq!(s.execute_checked(CMD, json!({"style": "loud", "size": "large", "position": "middle"})).unwrap()["captions"], 2);
        for id in &ids[..2] {
            let doc = doc(&s, *id);
            assert!(doc.all_caps && doc.apply_stroke && !doc.stroke_over_fill);
            let layering = s.active_comp().unwrap().layer(LayerId(*id)).unwrap().props.prop(FILL_AND_STROKE).unwrap().value.clone();
            assert!(matches!(layering, KV::Enum(ALL_FILLS_OVER_STROKES)), "a thick outline must not cover the letter before it: {layering:?}");
            assert!((doc.size - 1080.0 * 0.07 * 1.4).abs() < 1e-6);
            assert!((top_in_frame(&s, *id) - (1920.0 - 384.0) / 2.0).abs() < 1e-6, "{}", top_in_frame(&s, *id));
            assert_eq!(doc.text, "Hallo");
        }
        assert_eq!(doc(&s, ids[2]).size, 72.0);
        assert!(s.undo());
        assert!(s.project.same_content(&before));
    }

    #[test]
    fn switching_styles_removes_what_the_last_one_added() {
        let (mut s, ids) = session();
        let shadows = |s: &Session| {
            s.active_comp()
                .unwrap()
                .layer(LayerId(ids[0]))
                .unwrap()
                .layer_styles()
                .map_or(0, |styles| styles.groups().filter(|group| group.match_id == SHADOW).count())
        };
        s.execute_checked(CMD, json!({"style": "clean"})).unwrap();
        s.execute_checked(CMD, json!({"style": "clean"})).unwrap();
        assert_eq!(shadows(&s), 1);
        assert!(!doc(&s, ids[0]).apply_stroke);
        s.execute_checked(CMD, json!({"style": "yellow"})).unwrap();
        assert_eq!(shadows(&s), 0);
        assert!(doc(&s, ids[0]).apply_stroke);
        assert_eq!(doc(&s, ids[0]).size, 72.0);
    }

    #[test]
    fn rejects_unknown_values_and_compositions_without_captions() {
        let (mut s, ids) = session();
        for params in [json!({}), json!({"style": "comic"}), json!({"size": "huge"}), json!({"position": "left"})] {
            assert!(s.execute_checked(CMD, params).is_err());
        }
        assert_eq!(s.execute_checked(CMD, json!({"style": "outline", "layers": [ids[2]]})).unwrap()["captions"], 1);
        s.execute_checked("edit.clear", json!({"layers": ids})).unwrap();
        assert!(s.execute_checked(CMD, json!({"style": "clean"})).is_err());
    }
}
