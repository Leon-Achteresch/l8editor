use l8engine_automation::Backend;
use l8engine_engine::{
    color::BlendMode,
    project::{Comp, ItemId, Layer, LayerId, Project, Quality},
    geom::{Mat3, Rect, vec2},
    raster::{Image, accumulate_warp},
    render::{Placement, RenderOpts, Renderer, StackItem, budget::{limited, out_of_time}, frame_size},
};
use rayon::prelude::*;
use serde_json::{Value, json};
use std::collections::BTreeSet;

const MAGIC: u32 = 0x3847_5244;
const MAX_SIDE: u64 = 1920;
const MAX_LAYERS: usize = 64;
const MAX_PACKET_BYTES: usize = 128 * 1024 * 1024;

#[tauri::command]
pub async fn l8engine_drag_layers(engine: tauri::State<'_, crate::l8engine::Engine>, params: Value) -> Result<tauri::ipc::Response, String> {
    let result = engine.with(move |backend| crate::preview_pool::run(|| split(backend, &params))?)?;
    tauri::async_runtime::spawn_blocking(move || result.recv().map_err(|_| "Engine-Verbindung unterbrochen".to_string())?)
        .await
        .map_err(|error| format!("Vorschau fehlgeschlagen: {error}"))?
        .map(tauri::ipc::Response::new)
}

pub(crate) fn split(backend: &mut Backend, params: &Value) -> Result<Vec<u8>, String> {
    let deadline = backend.session().and_then(|session| session.preview_deadline());
    limited(deadline, || {
        let packet = split_whole(backend, params)?;
        Ok(if out_of_time() { unsupported() } else { packet })
    })
}

fn split_whole(backend: &mut Backend, params: &Value) -> Result<Vec<u8>, String> {
    let session = backend.session().ok_or("Vorschau benötigt eine lokale Engine-Sitzung")?;
    let id = session.active_comp_id().ok_or("Keine aktive Komposition")?;
    if params["comp"].as_u64() != Some(id.0) {
        return Err("Die Vorschau gehört zu einer anderen Komposition".into());
    }
    let max_side = params["maxSide"].as_u64().filter(|side| (1..=MAX_SIDE).contains(side)).ok_or("Ungültige Vorschauauflösung")?;
    let moved = params["layers"]
        .as_array()
        .filter(|layers| (1..=MAX_LAYERS).contains(&layers.len()))
        .and_then(|layers| layers.iter().map(|layer| layer.as_u64().map(LayerId)).collect::<Option<BTreeSet<_>>>())
        .ok_or("Ungültige Ebenenauswahl")?;
    let comp = session.project.comp(id).ok_or("Keine aktive Komposition")?;
    let time = session.time();
    let scale = (max_side as f64 / comp.width.max(comp.height).max(1) as f64).min(1.0);
    let opts = RenderOpts { scale, backend: l8engine_engine::render::Backend::Auto, ..Default::default() };
    let renderer = session.renderer(opts);
    let ctx = renderer.eval_ctx(id, time).ok_or("Keine aktive Komposition")?;
    if renderer.stack(&ctx).iter().any(|item| matches!(item, StackItem::Transition(_))) {
        return Ok(unsupported());
    }
    let visible = renderer.visible_layers(&ctx);
    let Some(run) = separable_run(&renderer, comp, &visible, &moved) else {
        return Ok(unsupported());
    };
    let (width, height) = frame_size(comp.width, comp.height, scale);
    let mut layers = vec![];
    let mut images = vec![];
    for layer in &visible[run.clone()] {
        let Some(buffer) = renderer.layer_buf(&ctx, layer) else { continue };
        let opacity = ctx.opacity(layer).clamp(0.0, 1.0);
        let placement = renderer.placement(&ctx, layer, &buffer);
        if placement.matrices.len() == 1 {
            layers.push(json!({"id": layer.id.0, "width": buffer.img.width, "height": buffer.img.height, "offset": buffer.offset, "scale": buffer.scale, "opacity": opacity}));
            images.push(premultiplied(&buffer.img));
            continue;
        }
        let Some((image, offset)) = blurred(&buffer.img, &placement, width, height) else {
            return Ok(unsupported());
        };
        layers.push(json!({"id": layer.id.0, "width": image.width, "height": image.height, "offset": offset, "scale": scale, "opacity": opacity, "placed": true}));
        images.push(premultiplied(&image));
    }
    let hidden_from = |from: usize| visible[from..].iter().map(|layer| layer.id).collect::<BTreeSet<_>>();
    let render = |hidden: BTreeSet<LayerId>| -> Option<Image> {
        let project = without_layers(&session.project, id, &hidden)?;
        let mut renderer = Renderer::new(&project, session.footage.as_ref(), session.render_opts(opts));
        renderer.expr = session.expr.as_deref();
        renderer.accel = session.accel.as_deref();
        renderer.cache = Some(&session.layer_cache);
        Some(renderer.comp_frame(id, time))
    };
    let below = render(hidden_from(run.start)).ok_or("Keine aktive Komposition")?;
    let above = (run.end < visible.len())
        .then(|| render(visible[..run.end].iter().map(|layer| layer.id).collect()))
        .flatten();
    let mut blobs = vec![below.to_rgba8_over(comp.background)];
    blobs.append(&mut images);
    blobs.extend(above.as_ref().map(premultiplied));
    if blobs.iter().map(Vec::len).sum::<usize>() > MAX_PACKET_BYTES {
        return Ok(unsupported());
    }
    Ok(packet(json!({"width": width, "height": height, "layers": layers, "above": above.is_some()}), &blobs))
}

fn blurred(source: &Image, placement: &Placement, width: u32, height: u32) -> Option<(Image, [f64; 2])> {
    let (columns, rows) = (f64::from(width), f64::from(height));
    let corners = Rect::from_size(f64::from(source.width), f64::from(source.height)).corners();
    let mut area = Rect::EMPTY;
    for matrix in &placement.matrices {
        corners.iter().for_each(|corner| area.include(matrix.apply(*corner)));
    }
    let area = area.inflate(1.0).round_out().intersect(&Rect::new(-columns, -rows, 2.0 * columns, 2.0 * rows));
    if area.is_empty() {
        return None;
    }
    let mut image = Image::new(area.width() as u32, area.height() as u32);
    let origin = Mat3::translate(vec2(-area.x0, -area.y0));
    let weight = 1.0 / placement.matrices.len() as f32;
    for matrix in &placement.matrices {
        accumulate_warp(&mut image, source, &(origin * *matrix), placement.sampling, weight);
    }
    Some((image, [-area.x0, -area.y0]))
}

fn separable_run(renderer: &Renderer, comp: &Comp, visible: &[&Layer], moved: &BTreeSet<LayerId>) -> Option<std::ops::Range<usize>> {
    let pipe = renderer.pipe();
    let converts = pipe.linear || pipe.to_blend().is_some() || pipe.output().is_some() || pipe.output_hdr().is_some();
    let moves_scene = comp.layers.iter().any(|layer| moved.contains(&layer.id) && (layer.is_3d() || layer.environment));
    if converts || moves_scene || depends_on(comp, moved) {
        return None;
    }
    let start = visible.iter().position(|layer| moved.contains(&layer.id))?;
    let end = start + visible[start..].iter().take_while(|layer| moved.contains(&layer.id)).count();
    let shown = visible.iter().filter(|layer| moved.contains(&layer.id)).count();
    let plain = visible[start..].iter().all(|layer| composites_plainly(layer)) && visible[start..end].iter().all(|layer| renderer.quality(layer) != Quality::Wireframe);
    (shown == end - start && plain).then_some(start..end)
}

fn composites_plainly(layer: &Layer) -> bool {
    layer.blend_mode == BlendMode::Normal
        && !layer.switches.adjustment
        && !layer.switches.collapse
        && !layer.is_3d()
        && !layer.preserve_transparency
        && layer.track_matte.is_none()
        && layer.props.sub("layerStyles").is_none_or(|styles| styles.children.is_empty())
}

fn depends_on(comp: &Comp, moved: &BTreeSet<LayerId>) -> bool {
    comp.layers.iter().any(|layer| crate::frame_keys::has_expression(&layer.props) || crate::frame_keys::references(layer).iter().any(|id| *id != layer.id && moved.contains(id)))
}

fn without_layers(project: &Project, id: ItemId, hidden: &BTreeSet<LayerId>) -> Option<Project> {
    let mut project = project.clone();
    for layer in project.comp_mut(id)?.layers.iter_mut() {
        if hidden.contains(&layer.id) {
            layer.switches.video = false;
        }
    }
    Some(project)
}

fn premultiplied(image: &Image) -> Vec<u8> {
    let mut out = vec![0; image.data.len() * 4];
    out.par_chunks_mut(4).with_min_len(4096).zip(&image.data).for_each(|(target, pixel)| {
        for (target, value) in target.iter_mut().zip(pixel) {
            *target = (value.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
        }
    });
    out
}

fn unsupported() -> Vec<u8> {
    packet(json!({"layers": []}), &[])
}

fn packet(meta: Value, blobs: &[Vec<u8>]) -> Vec<u8> {
    let mut meta = meta.to_string().into_bytes();
    meta.resize(meta.len().next_multiple_of(4), b' ');
    let mut out = Vec::with_capacity(8 + meta.len() + blobs.iter().map(Vec::len).sum::<usize>());
    out.extend_from_slice(&MAGIC.to_le_bytes());
    out.extend_from_slice(&(meta.len() as u32).to_le_bytes());
    out.extend_from_slice(&meta);
    for blob in blobs {
        out.extend_from_slice(blob);
    }
    out
}

#[cfg(test)]
#[path = "drag_layers_tests.rs"]
mod tests;
