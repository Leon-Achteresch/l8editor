use l8engine_engine::EditorState;
use l8engine_engine::commands::distinct;
use serde_json::{Map, Value};

macro_rules! shared_view {
    ($($field:ident),* $(,)?) => {
        const FIELDS: &[&str] = &[$(stringify!($field)),*];

        fn assign(held: &mut EditorState, sent: EditorState) {
            $(held.$field = sent.$field;)*
        }
    };
}

shared_view!(
    active_comp,
    open_comps,
    recent_comps,
    times,
    selected_layers,
    comp_selections,
    selected_props,
    selected_keys,
    project_selection,
    selected_vertices,
    snapping,
    snap_features,
    last_effect,
    region_of_interest,
    views3d,
    current_track,
    shape_tool,
    hide_locked_masks,
    essential_primary,
);

pub type View = Map<String, Value>;

pub fn capture(state: &EditorState) -> View {
    match serde_json::to_value(state) {
        Ok(Value::Object(fields)) => fields.into_iter().filter(|(name, _)| FIELDS.contains(&name.as_str())).collect(),
        _ => View::new(),
    }
}

pub fn changes(before: &View, after: View) -> View {
    after.into_iter().filter(|(name, value)| before.get(name) != Some(value)).collect()
}

pub fn adopt(held: &mut EditorState, changed: View) -> Result<(), String> {
    let Ok(Value::Object(mut fields)) = serde_json::to_value(&*held) else { return Err("Die Ansicht konnte nicht gelesen werden.".into()) };
    fields.extend(changed.into_iter().filter(|(name, _)| FIELDS.contains(&name.as_str())));
    let sent = serde_json::from_value(Value::Object(fields)).map_err(|_| "Die übertragene Ansicht ist ungültig.")?;
    assign(held, sent);
    held.selected_layers = distinct(std::mem::take(&mut held.selected_layers));
    held.selected_props = distinct(std::mem::take(&mut held.selected_props));
    held.selected_keys = distinct(std::mem::take(&mut held.selected_keys));
    held.selected_vertices = distinct(std::mem::take(&mut held.selected_vertices));
    held.project_selection = distinct(std::mem::take(&mut held.project_selection));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use l8engine_engine::project::{ItemId, LayerId};
    use serde_json::json;

    #[test]
    fn a_view_carries_selection_but_no_folders_or_clipboards() {
        let mut guest =
            EditorState { active_comp: Some(ItemId(4)), selected_layers: vec![LayerId(7)], watch_folder: Some("C:/geheim".into()), ..Default::default() };
        guest.clip_is_keys = true;
        let sent = capture(&guest);
        assert!(!serde_json::to_string(&sent).unwrap().contains("geheim"));
        let mut held = EditorState { clip_is_keys: true, watch_folder: Some("bleibt".into()), ..Default::default() };
        let mut hostile = sent.clone();
        hostile.insert("watch_folder".into(), json!("C:/fremd"));
        adopt(&mut held, hostile).unwrap();
        assert_eq!((held.active_comp, held.selected_layers, held.clip_is_keys), (Some(ItemId(4)), vec![LayerId(7)], true));
        assert_eq!(held.watch_folder.as_deref(), Some("bleibt"));
    }

    #[test]
    fn only_changed_parts_return_and_broken_views_change_nothing() {
        let mut state = EditorState::default();
        let before = capture(&state);
        state.selected_layers = vec![LayerId(3)];
        let changed = changes(&before, capture(&state));
        assert_eq!(changed.keys().collect::<Vec<_>>(), ["selected_layers"]);
        let broken = View::from_iter([("selected_layers".to_string(), json!("alle"))]);
        assert!(adopt(&mut state, broken).is_err());
        assert_eq!(state.selected_layers, vec![LayerId(3)]);
    }
}
