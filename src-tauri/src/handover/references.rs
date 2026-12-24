use super::names::file_name;
use l8engine_engine::keyframe::{Value, names_network_file};
use l8engine_engine::project::props::ParamUi;
use l8engine_engine::project::render_queue::{OutputModule, RenderStatus};
use l8engine_engine::project::{Footage, FootageKind, ItemId, ItemKind, Project, Property, essential};
use l8engine_engine::{doc_path, effects};
use std::collections::HashSet;
use std::path::Path;
use std::sync::LazyLock;

const TEXT_FILE_PARAMS: [&str; 3] = ["inputLutFile", "lookFile", "shapeData"];

pub fn each_footage(project: &mut Project, visit: &mut dyn FnMut(&str, &mut Footage)) {
    for item in project.items.values_mut() {
        if let ItemKind::Footage(footage) = &mut item.kind {
            visit(&item.name, footage);
        }
        if let Some(proxy) = &mut item.proxy {
            visit(&item.name, &mut proxy.footage);
        }
    }
}

pub fn each_property(project: &mut Project, visit: &mut dyn FnMut(&mut Property)) {
    let comps: Vec<ItemId> = project.comps().map(|(id, _)| *id).collect();
    for id in comps {
        let Some(comp) = project.comp_mut(id) else { continue };
        for layer in comp.layers.iter_mut() {
            layer.props.walk_mut(visit);
        }
    }
}

pub fn values(property: &mut Property) -> impl Iterator<Item = &mut Value> {
    std::iter::once(&mut property.value).chain(property.keys.iter_mut().map(|key| &mut key.value))
}

pub fn each_file_text(project: &mut Project, visit: &mut dyn FnMut(&mut String)) {
    each_property(project, &mut |property| {
        let name = leaf(&property.match_id);
        let names_file = matches!(property.ui, ParamUi::File { .. }) || TEXT_FILE_PARAMS.contains(&name);
        let free_text = FREE_TEXTS.contains(name);
        for value in values(property) {
            if let Value::Str(text) = value
                && !is_inline(text)
                && (names_file || names_network_file(text) || (is_rooted(text) && !free_text))
            {
                visit(text);
            }
        }
    });
}

static FREE_TEXTS: LazyLock<HashSet<&'static str>> = LazyLock::new(|| {
    let params = || effects::registry().iter().flat_map(|effect| &effect.params);
    let files: HashSet<&str> = params().filter(|param| matches!(param.ui, ParamUi::File { .. })).map(|param| leaf(param.id)).chain(TEXT_FILE_PARAMS).collect();
    params().filter(|param| matches!(param.ui, ParamUi::Text)).map(|param| leaf(param.id)).filter(|name| !files.contains(name)).collect()
});

fn leaf(id: &str) -> &str {
    id.rsplit('/').next().unwrap_or_default()
}

fn is_inline(text: &str) -> bool {
    let content = text.contains('\n') || text.trim_start().starts_with(['{', '[']);
    text.trim().is_empty() || (content && !is_rooted(text))
}

fn is_rooted(text: &str) -> bool {
    let text = text.trim_start();
    let drive = matches!(text.as_bytes(), [letter, b':', b'/' | b'\\', ..] if letter.is_ascii_alphabetic());
    let folder = text.strip_prefix(['/', '\\']).is_some_and(|rest| rest.find(['/', '\\']).is_some_and(|end| end > 0) && !rest.starts_with(char::is_whitespace));
    drive || folder || names_network_file(text) || text.to_ascii_lowercase().starts_with("file:")
}

pub fn remove_unused(project: &mut Project) -> usize {
    let mut used: HashSet<ItemId> = project.comps().flat_map(|(id, _)| essential::dependencies(project, *id)).collect();
    let mut expressions = vec![];
    each_property(&mut project.clone(), &mut |property| expressions.extend(property.expr.take().map(|expression| expression.text)));
    used.extend(project.items.values().filter(|item| expressions.iter().any(|text| text.contains(&item.name))).map(|item| item.id));
    let before = project.items.len();
    project.items.retain(|id, item| match &item.kind {
        ItemKind::Footage(footage) => footage.kind == FootageKind::Data || used.contains(id),
        _ => true,
    });
    before - project.items.len()
}

pub fn strip_outputs(project: &mut Project) {
    project.render_prefs.overflow_folders.clear();
    project.render_templates.output_modules.iter_mut().for_each(strip_output);
    for item in &mut project.render_queue {
        item.last_output = None;
        item.kept.clear();
        if let RenderStatus::Failed(reason) = &mut item.status {
            reason.clear();
        }
        strip_output(&mut item.output);
        item.extra_outputs.iter_mut().for_each(strip_output);
    }
}

fn strip_output(output: &mut OutputModule) {
    output.destination_root = None;
    output.output = file_name(&output.output).to_string();
}

pub fn localize(project: &mut Project, packed: &HashSet<&str>, root: &Path, document: &Path) {
    let absolute = |entry: &str| {
        let path = entry.split('/').fold(root.to_path_buf(), |path, segment| path.join(segment)).to_string_lossy().into_owned();
        doc_path::resolve(&path, document.to_str()).map_or(path, |resolved| resolved.to_string_lossy().into_owned())
    };
    let place = |path: &mut String| {
        let found = packed.contains(path.as_str());
        *path = if found { absolute(path) } else { file_name(path).to_string() };
        found
    };
    each_footage(project, &mut |_, footage| {
        let found = place(&mut footage.path);
        let frames = footage.sequence.iter_mut().filter_map(|frame| place(frame).then_some(())).count();
        footage.missing = !found && frames == 0;
    });
    each_file_text(project, &mut |text| {
        place(text);
    });
    strip_outputs(project);
}
