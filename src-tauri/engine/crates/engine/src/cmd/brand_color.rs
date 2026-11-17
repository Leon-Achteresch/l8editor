//! Explicit, revision-bound links from solid shape paints to ordinary Color Controls.

use l8engine_keyframe::Value as KV;
use l8engine_project::{Comp, Expression, GroupKind, ItemId, Layer, LayerId, LayerSource, Node, ParamUi, PropGroup, Property, build::Ids};
use serde_json::{Value, json};

use super::{CommandSpec, bad, layer_mut, link::reference_with};
use crate::{Result, Session, cmd, query};

mod types;
use types::{Apply, Choice, Plan, Preview, Role, RoleId, Target};

const CONTROL: &str = "ec.control.color";
const MAX_SAFE_ID: u64 = 9_007_199_254_740_991;

fn invalid(message: impl Into<String>) -> crate::EngineError {
    bad("color.bindRole", message)
}

fn rgba(p: &Property) -> Option<[f64; 4]> {
    match p.value {
        KV::Color(color) if color.iter().all(|c| (0.0..=1.0).contains(c)) && p.ui == ParamUi::Color => Some(color),
        _ => None,
    }
}

fn target(s: &Session, t: Target) -> Result<(&Comp, &Layer, &Property, String)> {
    if s.tracking_cancelled() {
        return Err(crate::EngineError::Cancelled);
    }
    if [t.comp, t.layer, t.prop, s.revision, s.script_ui.project_epoch].iter().any(|id| *id > MAX_SAFE_ID)
        || s.state.active_comp != Some(ItemId(t.comp))
        || s.state.selected_layers.as_slice() != [LayerId(t.layer)]
        || s.state.text_edit.is_some()
    {
        return Err(invalid("Wähle genau eine aktive Zielebene und beende die Textbearbeitung."));
    }
    let comp = s.project.comp(ItemId(t.comp)).ok_or(crate::EngineError::NoComp)?;
    let layer = comp.layer(LayerId(t.layer)).ok_or_else(|| invalid("Zielebene fehlt."))?;
    let mut matches = 0;
    layer.props.walk("", &mut |_, p| {
        if p.uid == t.prop {
            matches += 1;
        }
    });
    if matches != 1 || comp.layers.iter().filter(|candidate| candidate.id == layer.id).count() != 1 {
        return Err(invalid("Die Farbproperty ist nicht eindeutig."));
    }
    let chain = layer.props.node_chain(t.prop).ok_or_else(|| invalid("Zieleigenschaft fehlt."))?;
    let Some((Node::Prop(p), groups)) = chain.split_last().map(|(node, groups)| (*node, groups)) else {
        return Err(invalid("Ziel muss eine Farbeigenschaft sein."));
    };
    let supported = groups.split_last().is_some_and(|(paint, ancestors)| {
        matches!(paint, Node::Group(g) if matches!(g.match_id.as_str(), "fill" | "stroke") && g.get("color").is_some_and(|color| color.uid == t.prop))
            && !ancestors.is_empty()
            && ancestors.len() % 2 == 1
            && ancestors.iter().enumerate().all(|(i, n)| {
                let expected = if i % 2 == 0 { "contents" } else { "group" };
                matches!(n, Node::Group(g) if g.match_id == expected)
            })
    });
    if !matches!(layer.source, LayerSource::Shape)
        || !supported
        || p.match_id != "color"
        || layer.switches.locked
        || p.expr.is_some()
        || !p.keys.is_empty()
        || rgba(p).is_none()
    {
        return Err(invalid("Nur statische Formfüllungen und -konturen ohne Expression auf einer entsperrten Ebene sind verfügbar."));
    }
    let name = std::iter::once(layer.name.as_str())
        .chain(groups.iter().skip(1).filter(|g| g.match_id() != "contents").map(|g| g.name()))
        .chain(std::iter::once(p.name.as_str()))
        .collect::<Vec<_>>()
        .join(" / ");
    Ok((comp, layer, p, name))
}

fn control(group: &PropGroup) -> Option<(&Property, [f64; 4])> {
    if !group.enabled || !matches!(&group.kind, GroupKind::Effect { effect } if effect == CONTROL) {
        return None;
    }
    let [Node::Prop(p)] = group.children.as_slice() else { return None };
    if p.match_id != "color" || p.uid > MAX_SAFE_ID || p.expr.is_some() || !p.keys.is_empty() {
        return None;
    }
    Some((p, rgba(p)?))
}

fn roles(s: &mut Session, params: &Value) -> Result<Value> {
    let t = serde_json::from_value(params["target"].clone()).map_err(|_| invalid("Explizites Farbziel fehlt."))?;
    let (comp, _, _, target_name) = target(s, t)?;
    let roles: Vec<_> = comp
        .layers
        .iter()
        .filter(|layer| layer.id.0 <= MAX_SAFE_ID)
        .flat_map(|layer| {
            layer.effects().into_iter().flat_map(PropGroup::groups).filter_map(|group| {
                let (_, color) = control(group)?;
                (group.uid <= MAX_SAFE_ID).then(|| Role {
                    id: RoleId { layer: layer.id.0, effect: group.uid },
                    layer_name: layer.name.clone(),
                    name: group.name.clone(),
                    color,
                })
            })
        })
        .collect();
    Ok(json!({"target":t,"targetName":target_name,"roles":roles}))
}

fn new_control(s: &Session, layer: &Layer, name: &str, rgb: [u8; 3]) -> Result<(PropGroup, u64)> {
    let name = name.trim();
    let effects = layer.effects().ok_or_else(|| invalid("Auf der Zielebene sind keine Effekte verfügbar."))?;
    let name_key = |value: &str| value.chars().filter(|c| !c.is_whitespace()).flat_map(char::to_lowercase).collect::<String>();
    if name.is_empty() || name.chars().count() > 48 || name.chars().any(char::is_control) {
        return Err(invalid("Gib der Rolle einen Namen mit 1 bis 48 Zeichen."));
    }
    let name = format!("Markenfarbe · {name}");
    let key = name_key(&name);
    if effects.children.iter().any(|n| name_key(n.name()) == key || name_key(n.match_id()) == key) {
        return Err(invalid("Auf dieser Ebene gibt es bereits eine Rolle mit diesem Namen."));
    }
    let mut next = s.project.next_id;
    if next > MAX_SAFE_ID - 2 {
        return Err(invalid("Keine sichere ID für ein weiteres Color Control verfügbar."));
    }
    let spec = l8engine_effects::find(CONTROL).ok_or_else(|| invalid("Color Control ist in dieser Engine nicht verfügbar."))?;
    let mut group = l8engine_effects::instantiate(spec, &mut Ids(&mut next), &name, [1.0, 1.0]);
    let [r, g, b] = rgb.map(|v| f64::from(v) / 255.0);
    group.get_mut("color").ok_or_else(|| invalid("Color Control hat keinen Farbwert."))?.value = KV::Color([r, g, b, 1.0]);
    Ok((group, next))
}

fn plan(s: &Session, t: Target, choice: Choice) -> Result<(Plan, Option<(PropGroup, u64)>)> {
    let (comp, layer, p, target_name) = target(s, t)?;
    let (role, new) = match &choice {
        Choice::New { name, rgb } => {
            let (group, next) = new_control(s, layer, name, *rgb)?;
            (RoleId { layer: t.layer, effect: group.uid }, Some((group, next)))
        }
        Choice::Existing { role } => (*role, None),
    };
    let proposed = if let Some((group, _)) = &new {
        let mut proposed = comp.clone();
        proposed
            .layer_mut(layer.id)
            .and_then(|l| l.props.sub_mut("effects"))
            .ok_or_else(|| invalid("Effektgruppe fehlt."))?
            .children
            .push(group.clone().into());
        Some(proposed)
    } else {
        None
    };
    let comp = proposed.as_ref().unwrap_or(comp);
    let source = comp.layer(LayerId(role.layer)).filter(|_| role.layer <= MAX_SAFE_ID).ok_or_else(|| invalid("Rollenebene fehlt."))?;
    let group = source
        .effects()
        .and_then(|g| g.groups().find(|effect| effect.uid == role.effect))
        .filter(|_| role.effect <= MAX_SAFE_ID)
        .ok_or_else(|| invalid("Color Control fehlt."))?;
    let (source_prop, color) = control(group).ok_or_else(|| invalid("Wähle ein aktives Color Control ohne Keyframes oder Expression."))?;
    let reference = reference_with(comp, layer, source, source_prop.uid, true, true).ok_or_else(|| invalid("Color Control ist nicht referenzierbar."))?;
    // The pick whip resolves names at runtime. If an edit makes a name point elsewhere,
    // fail with an expression error and leave the original paint as the render fallback.
    let expression = format!(
        "// l8editor:brand-color:v1\nvar role = {reference};\nif (role.__uid !== {}) throw new Error('Color role reference changed');\nvar rgb = role.value;\n[rgb[0], rgb[1], rgb[2], value[3]]",
        source_prop.uid
    );
    let expr = s.expr.as_deref().ok_or_else(|| invalid("Die Expression-Auswertung ist nicht verfügbar."))?;
    if let Some(check) = s.expr_check {
        check(&expression).map_err(invalid)?;
    }
    let before = rgba(p).ok_or_else(|| invalid("Ungültiger Grundwert."))?;
    let [r, g, b, _] = color;
    let after = [r, g, b, before[3]];
    let mut preview = p.clone();
    preview.expr = Some(Expression { text: expression.clone(), enabled: true });
    let layer = comp.layer(layer.id).ok_or_else(|| invalid("Zielebene fehlt."))?;
    let mut ctx = crate::render::EvalCtx::new(&s.project, ItemId(t.comp), comp, s.time());
    ctx.expr = Some(expr);
    let evaluated = expr.eval(&ctx, layer, &preview, &p.value).map_err(|e| invalid(format!("Die Rolle lässt sich nicht eindeutig auswerten: {e}")))?;
    if evaluated != KV::Color(after) {
        return Err(invalid("Der ausgewertete Farbwert stimmt nicht mit dem gewählten Control überein."));
    }
    Ok((
        Plan {
            target: t,
            target_name,
            choice,
            role,
            role_name: group.name.clone(),
            role_layer_name: source.name.clone(),
            before,
            after,
            expression,
            revision: s.revision,
            project_epoch: s.script_ui.project_epoch,
        },
        new,
    ))
}

fn preview(s: &mut Session, params: &Value) -> Result<Value> {
    let request: Preview = serde_json::from_value(params.clone()).map_err(|_| invalid("Farbziel und Rollenwahl fehlen."))?;
    Ok(json!(plan(s, request.target, request.choice)?.0))
}

fn apply(s: &mut Session, params: &Value) -> Result<Value> {
    let request: Apply = serde_json::from_value(params.clone()).map_err(|_| invalid("Vollständiger bestätigter Farbplan erforderlich."))?;
    let expected = request.expected_plan;
    if !request.confirm_binding || expected.revision != s.revision || expected.project_epoch != s.script_ui.project_epoch {
        return Err(invalid("Farbplan veraltet oder nicht bestätigt. Erneut prüfen."));
    }
    let (current, new) = plan(s, expected.target, expected.choice.clone())?;
    if current != expected {
        return Err(invalid("Farbplan hat sich geändert. Erneut prüfen."));
    }
    let t = current.target;
    s.edit("Bind Color Role", None, |project, _| {
        let layer = layer_mut(project, ItemId(t.comp), LayerId(t.layer))?;
        if let Some((group, _)) = &new {
            layer.props.sub_mut("effects").ok_or_else(|| invalid("Effektgruppe fehlt."))?.children.push(group.clone().into());
        }
        let property = layer.props.find_mut(t.prop).ok_or_else(|| invalid("Zieleigenschaft fehlt."))?;
        property.expr = Some(Expression { text: current.expression, enabled: true });
        if let Some((_, next)) = new {
            project.next_id = next;
        }
        Ok(())
    })?;
    Ok(json!({"changed":true}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!("color.roles", "Color Controls for Shape Paint", "{target:{comp,layer,prop}}", roles),
        query!("color.rolePlan", "Preview Color Binding", "{target:{comp,layer,prop},choice}", preview),
        cmd!("color.bindRole", "Bind Color Role", [], None, "{expectedPlan,confirmBinding}", super::always, apply),
    ]
}

#[cfg(test)]
mod tests;
