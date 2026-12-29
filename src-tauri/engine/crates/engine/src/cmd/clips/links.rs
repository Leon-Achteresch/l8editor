use std::collections::HashMap;

use l8engine_keyframe::Value as KV;
use l8engine_project::{Comp, GroupKind, Layer, LayerId, Node, PropGroup, TrackMatte};

fn aim_trackers(group: &mut PropGroup, link: &impl Fn(LayerId) -> Option<LayerId>) {
    if let GroupKind::Tracker { settings } = &mut group.kind {
        settings.target = settings.target.and_then(link);
    }
    for child in &mut group.children {
        if let Node::Group(group) = child {
            aim_trackers(group, link);
        }
    }
}

pub(crate) fn relink(layer: &mut Layer, link: impl Fn(LayerId) -> Option<LayerId>) {
    layer.parent = layer.parent.and_then(&link);
    layer.track_matte = layer.track_matte.and_then(|matte| link(matte.layer).map(|layer| TrackMatte { layer, ..matte }));
    aim_trackers(&mut layer.props, &link);
    let follow = |value: &mut KV| {
        if let KV::Layer(Some(id)) = value {
            *value = KV::Layer(link(LayerId(*id)).map(|id| id.0));
        }
    };
    layer.props.walk_mut(&mut |property| {
        follow(&mut property.value);
        for key in &mut property.keys {
            follow(&mut key.value);
        }
    });
}

pub(super) fn hand_over(comp: &mut Comp, heirs: &HashMap<LayerId, LayerId>) {
    if heirs.is_empty() {
        return;
    }
    let alive: std::collections::HashSet<LayerId> = comp.layers.iter().map(|layer| layer.id).collect();
    let heir = |id: LayerId| if alive.contains(&id) { Some(id) } else { heirs.get(&id).copied() };
    for layer in &mut comp.layers {
        relink(layer, heir);
    }
}
