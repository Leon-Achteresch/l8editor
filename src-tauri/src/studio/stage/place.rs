use super::store::{Used, used};
use crate::studio::tools::input::seconds;
use l8engine_automation::Backend;
use l8engine_engine::Session;
use l8engine_engine::color::Label;
use l8engine_engine::project::{AlphaMode, Comp, Footage, ItemId, ItemKind, Layer, LayerId, LayerSource, Project};
use l8engine_engine::time::Tick;
use serde_json::{Value, json};
use std::path::Path;

const NO_SESSION: &str = "Keine lokale Engine-Sitzung";
const UNREADABLE: &str = "Die fertige Szene ist nicht lesbar. Versuch es noch einmal.";
const NOT_PLACED: &str = "Die Szene ließ sich nicht einsetzen";
const COMP_GONE: &str = "Die Komposition für diese Szene gibt es nicht mehr. Gib comp an.";
const CENTRE_SLACK: f64 = 0.5;

pub struct Setting {
    pub name: String,
    pub comp: ItemId,
    pub start: Option<f64>,
    pub film: Option<Footage>,
    pub sound: Option<Footage>,
    pub covers: bool,
}

type Spot = (ItemId, LayerId);

struct End {
    spot: Spot,
    out: Tick,
}

pub fn probed(path: &Path, transparent: bool) -> Result<Footage, String> {
    let mut footage = l8engine_media::probe(path).map_err(|_| UNREADABLE)?;
    if transparent {
        footage.alpha = AlphaMode::Straight;
    }
    Ok(footage)
}

fn session(backend: &mut Backend) -> Result<&mut Session, String> {
    backend.session().ok_or_else(|| NO_SESSION.to_string())
}

fn exec(backend: &mut Backend, command: &str, params: Value) -> Result<Value, String> {
    backend.exec(command, params).map_err(|error| format!("{NOT_PLACED}: {error}"))
}

fn uses(layer: &Layer, items: &[ItemId]) -> bool {
    matches!(&layer.source, LayerSource::Footage { item } if items.contains(item))
}

fn spots(project: &Project, items: &[ItemId]) -> Vec<Spot> {
    project.comps().flat_map(|(comp, inside)| inside.layers.iter().filter(|layer| uses(layer, items)).map(|layer| (*comp, layer.id))).collect()
}

fn layer(project: &Project, (comp, id): Spot) -> Option<(&Comp, &Layer)> {
    let comp = project.comp(comp)?;
    Some((comp, comp.layer(id)?))
}

fn length(project: &Project, item: ItemId) -> Option<Tick> {
    if let ItemKind::Footage(footage) = &project.item(item)?.kind { Some(footage.duration) } else { None }
}

fn ends(project: &Project, items: &[ItemId], new: Tick, hints: &mut Vec<String>) -> Vec<End> {
    let mut found = Vec::new();
    for spot in spots(project, items) {
        let Some((comp, layer)) = layer(project, spot) else { continue };
        let Some(old) = layer.source.item().and_then(|item| length(project, item)).filter(|_| layer.stretch > 0.0) else { continue };
        let half = Tick(comp.frame_duration().0 / 2);
        let (before, after) = (layer.comp_time(old), layer.comp_time(new));
        if Tick((layer.out_point.0 - before.0).abs()) <= half {
            if Tick((after.0 - before.0).abs()) > half {
                found.push(End { spot, out: after });
            }
        } else if layer.out_point.0 > after.0 + half.0 {
            hints.push(format!("Ebene {} endet bei {} s, die neue Fassung der Szene schon bei {} s. Danach ist dort nichts zu sehen: Kürze die Ebene mit layer.timing oder verlängere die Szene.", spot.1.0, seconds(layer.out_point.seconds()), seconds(after.seconds())));
        }
    }
    found
}

fn centre(footage: &Footage) -> [f64; 2] {
    [f64::from(footage.width) / 2.0, f64::from(footage.height) / 2.0]
}

fn swap(project: &mut Project, items: &[ItemId], new: &Footage) {
    for id in items {
        let Some(item) = project.item_mut(*id) else { continue };
        let ItemKind::Footage(old) = std::mem::replace(&mut item.kind, ItemKind::Footage(new.clone())) else { continue };
        let (before, after) = (centre(&old), centre(new));
        if before == after {
            continue;
        }
        for (comp, id) in spots(project, &[*id]) {
            let anchor = project.comp_mut(comp).and_then(|comp| comp.layer_mut(id)).and_then(|layer| layer.props.prop_mut("transform/anchor"));
            let Some(anchor) = anchor.filter(|anchor| !anchor.is_animated()) else { continue };
            let [x, y] = anchor.value.as_vec2();
            if (x - before[0]).abs() <= CENTRE_SLACK && (y - before[1]).abs() <= CENTRE_SLACK {
                anchor.value = l8engine_engine::keyframe::Value::Vec3([after[0], after[1], 0.0]);
            }
        }
    }
}

fn exchange(backend: &mut Backend, items: &[ItemId], new: &Footage, hints: &mut Vec<String>) -> Result<(), String> {
    let session = session(backend)?;
    let ends = ends(&session.project, items, new.duration, hints);
    session.edit("Szene ersetzen", None, |project, _| {
        swap(project, items, new);
        Ok(())
    }).map_err(|error| format!("{NOT_PLACED}: {error}"))?;
    for End { spot: (comp, layer), out } in ends {
        exec(backend, "layer.timing", json!({"comp": comp.0, "layers": [layer.0], "out": out.seconds()}))?;
    }
    Ok(())
}

fn add(backend: &mut Backend, name: &str, label: Label, footage: Footage) -> Result<ItemId, String> {
    let made = session(backend)?.edit("Szene einsetzen", None, |project, _| Ok(project.add_item(name, label, None, ItemKind::Footage(footage))));
    made.map_err(|error| format!("{NOT_PLACED}: {error}"))
}

fn insert(backend: &mut Backend, comp: ItemId, mut params: Value) -> Result<Spot, String> {
    params["comp"] = json!(comp.0);
    let made = exec(backend, "layer.addItem", params)?;
    Ok((comp, LayerId(made["layer"].as_u64().ok_or(NOT_PLACED)?)))
}

fn insert_sound(backend: &mut Backend, item: ItemId, film: Spot) -> Result<(), String> {
    let project = session(backend)?.project.clone();
    let (comp, shown) = layer(&project, film).ok_or(NOT_PLACED)?;
    let below = comp.layers.iter().position(|layer| layer.id == film.1).map_or(1, |place| place + 2);
    let times = json!({"item": item.0, "time": shown.start_time.seconds(), "in": shown.in_point.seconds(), "out": shown.out_point.seconds(), "index": below});
    let sound = insert(backend, film.0, times)?;
    exec(backend, "clip.group", json!({"comp": film.0.0, "layers": [film.1.0, sound.1.0]})).map(drop)
}

fn move_to(backend: &mut Backend, comp: ItemId, lead: LayerId, others: &[ItemId], start: f64) -> Result<(), String> {
    let project = session(backend)?.project.clone();
    let inside = project.comp(comp).ok_or(COMP_GONE)?;
    let before = inside.layer(lead).ok_or(NOT_PLACED)?.start_time;
    let along = inside.layers.iter().filter(|layer| layer.id != lead && uses(layer, others) && layer.start_time == before).map(|layer| layer.id.0);
    let layers: Vec<u64> = std::iter::once(lead.0).chain(along).collect();
    exec(backend, "layer.timing", json!({"comp": comp.0, "layers": layers, "start": start})).map(drop)
}

fn told(project: &Project, spots: &[Spot], hints: &mut Vec<String>) -> String {
    let lines = spots.iter().filter_map(|spot| {
        let (comp, layer) = layer(project, *spot)?;
        let (from, to) = (layer.in_point.seconds(), layer.out_point.seconds());
        let over = to - comp.duration.seconds();
        if over > comp.frame_duration().seconds() {
            hints.push(format!("Ebene {} ragt {} s über das Ende der Komposition hinaus ({} s). Verlängere sie mit comp.settings oder kürze die Szene.", layer.id.0, seconds(over), seconds(comp.duration.seconds())));
        }
        let name = project.item(spot.0).map(|item| item.name.as_str()).unwrap_or_default();
        Some(format!("Ebene {} in „{name}“, {}–{} s", layer.id.0, seconds(from), seconds(to)))
    });
    lines.collect::<Vec<_>>().join("; ")
}

pub fn where_used(project: &Project, used: &Used) -> String {
    let items: Vec<ItemId> = used.films.iter().chain(&used.sounds).copied().collect();
    told(project, &spots(project, &items), &mut Vec::new())
}

pub fn place(backend: &mut Backend, setting: Setting) -> Result<(String, Vec<String>), String> {
    let mut hints = Vec::new();
    let known = session(backend)?.project.clone();
    known.comp(setting.comp).ok_or(COMP_GONE)?;
    let mut used = used(&known, &setting.name).unwrap_or_default();
    let had_sound = !spots(&known, &used.sounds).is_empty();
    let sound_name = format!("{} Ton", setting.name);
    let silent = setting.film.is_some() && setting.sound.is_none();

    if let Some(film) = &setting.film {
        exchange(backend, &used.films, film, &mut hints)?;
        if used.films.is_empty() {
            used.films.push(add(backend, &setting.name, Label::Aqua, film.clone())?);
        }
    }
    if let Some(sound) = &setting.sound {
        exchange(backend, &used.sounds, sound, &mut hints)?;
        if used.sounds.is_empty() {
            used.sounds.push(add(backend, &sound_name, Label::SeaFoam, sound.clone())?);
        }
    }
    if silent && !used.sounds.is_empty() {
        exec(backend, "project.delete", json!({"items": used.sounds.iter().map(|item| item.0).collect::<Vec<_>>()}))?;
        used.sounds.clear();
    }

    let (lead, others) = if setting.film.is_some() { (&used.films, &used.sounds) } else { (&used.sounds, &used.films) };
    let lead_item = *lead.first().ok_or(NOT_PLACED)?;
    let project = session(backend)?.project.clone();
    let all = spots(&project, lead);
    let here: Vec<LayerId> = all.iter().filter(|(comp, _)| *comp == setting.comp).map(|(_, layer)| *layer).collect();
    match (setting.start, here.as_slice()) {
        (Some(start), [only]) => move_to(backend, setting.comp, *only, others, start)?,
        (Some(_), [_, _, ..]) => hints.push(format!("Die Szene liegt {}-mal in dieser Komposition. start wurde nicht angewendet: Verschiebe die gemeinte Ebene mit layer.timing.", here.len())),
        (None, _) if !all.is_empty() => {}
        (start, _) => {
            let start = start.unwrap_or(0.0);
            let bottom = project.comp(setting.comp).map_or(1, |comp| comp.layers.len() + 1);
            let made = match (&setting.film, setting.covers) {
                (None, _) => insert(backend, setting.comp, json!({"item": lead_item.0, "time": start, "index": bottom}))?,
                (Some(_), true) => insert(backend, setting.comp, json!({"item": lead_item.0, "time": start, "fit": true}))?,
                (Some(_), false) => insert(backend, setting.comp, json!({"item": lead_item.0, "time": start, "index": 1}))?,
            };
            if let (Some(_), Some(sound), true) = (&setting.film, used.sounds.first(), had_sound) {
                insert_sound(backend, *sound, made)?;
            }
        }
    }
    if let (Some(_), Some(sound), false) = (&setting.film, used.sounds.first().copied(), had_sound) {
        let films = spots(&session(backend)?.project, &used.films);
        for film in films {
            insert_sound(backend, sound, film)?;
        }
    }
    let project = session(backend)?.project.clone();
    let items: Vec<ItemId> = used.films.iter().chain(&used.sounds).copied().collect();
    let text = told(&project, &spots(&project, &items), &mut hints);
    Ok((text, hints))
}
