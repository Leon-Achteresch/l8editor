//! Conservative whole-frame reuse. Unknown or time-dependent sources always render normally.
use l8engine_engine::project::{ItemId, LayerSource, Node, Project, PropGroup};

fn constant_properties(group: &PropGroup) -> bool {
    group.children.iter().all(|node| match node {
        Node::Prop(property) => property.keys.is_empty() && property.expr.is_none(),
        Node::Group(child) => constant_properties(child),
    })
}

pub fn reusable_comp(project: &Project, id: ItemId) -> bool {
    if project.item(id).is_none_or(|item| item.proxy.is_some()) {
        return false;
    }
    let Some(comp) = project.comp(id) else {
        return false;
    };
    comp.layers.iter().all(|layer| {
        matches!(
            layer.source,
            LayerSource::Solid { .. } | LayerSource::Text | LayerSource::Null
        ) && !layer.is_3d()
            && !layer.switches.motion_blur
            && layer.source.item().is_none_or(|source| {
                project
                    .item(source)
                    .is_some_and(|item| item.proxy.is_none())
            })
            && layer
                .effects()
                .is_none_or(|effects| effects.children.is_empty())
            && layer
                .props
                .group("text/animators")
                .is_none_or(|animators| animators.children.is_empty())
            && constant_properties(&layer.props)
    })
}
