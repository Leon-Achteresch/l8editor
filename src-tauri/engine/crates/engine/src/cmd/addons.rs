mod beat_words;
mod catalog;
mod highlight;
mod karaoke;
mod keys;
mod match_cut;
mod numbers;
mod pictures;
mod ripple;
mod sound;
mod stage;
mod subtitles;
mod talk;
mod ticker;
mod values;
mod words;

use l8engine_color::Label;
use l8engine_project::build;
use l8engine_project::{AddonSource, Comp, Item, ItemId, ItemKind, Layer, LayerId, LayerSource, Project};
use l8engine_time::{FrameRate, Tick};
use serde_json::{Map, Value, json};
use std::sync::Arc;

use super::app_more::grouped;
use super::{CommandSpec, always, b_p, comp_id, f_p, layer_p, str_p};
use crate::{EngineError, Result, Session, cmd, query};
use catalog::{Addon, FieldKind, Span};
use sound::Sound;
use stage::{Entrance, Stage};
use values::Values;

pub use catalog::{ADDONS_JSON, load};
pub(super) use ripple::{captions, fills_the_video, follow_cuts};

const FOLDER: &str = "Add-ons";
const FALLBACK_FORMAT: &str = "9:16";
const NEW_RATE: FrameRate = FrameRate::FPS_30;
const PREVIEW_RATE: f64 = 15.0;
const PREVIEW_SECONDS: f64 = 8.0;
const LAPSE_FRAMES: usize = 60;
const NAME_CHARS: usize = 28;

type Build = fn(&mut Stage, &Values, &Sound) -> std::result::Result<f64, String>;

fn builder(id: &str) -> Option<Build> {
    Some(match id {
        "highlight" => highlight::build,
        "karaoke" => karaoke::build,
        "words" => beat_words::build,
        "ticker" => ticker::build,
        "matchCut" => match_cut::build,
        "counter" => numbers::counter,
        "bars" => numbers::bars,
        "progress" => numbers::progress,
        "poll" => numbers::poll,
        "chat" => talk::chat,
        "comment" => talk::comment,
        "outro" => talk::outro,
        "compare" => pictures::compare,
        "carousel" => pictures::carousel,
        "zoom" => pictures::zoom,
        _ => return None,
    })
}

fn failed(message: impl Into<String>) -> EngineError {
    EngineError::Other(message.into())
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Place {
    comp: ItemId,
    start: f64,
}

struct Plan {
    addon: &'static Addon,
    values: Values,
    size: [u32; 2],
    rate: FrameRate,
    place: Option<Place>,
    whole: f64,
    overlay: bool,
    notes: Vec<String>,
}

struct Built {
    comp: Comp,
    seconds: f64,
    notes: Vec<String>,
    entrances: Vec<Entrance>,
}

struct Made {
    comp: ItemId,
    seconds: f64,
    notes: Vec<String>,
}

fn addon_p(p: &Value) -> Result<&'static Addon> {
    let name = str_p(p, "id").ok_or_else(|| failed("`id` fehlt. addon.list zeigt alle Add-ons."))?;
    catalog::find(name).ok_or_else(|| {
        let known: Vec<&str> = catalog::all().iter().map(|addon| addon.id.as_str()).collect();
        failed(format!("Das Add-on „{name}“ gibt es nicht. Vorhanden: {}.", known.join(", ")))
    })
}

fn values_p(p: &Value) -> Result<Map<String, Value>> {
    match p.get("values") {
        None | Some(Value::Null) => Ok(Map::new()),
        Some(Value::Object(values)) => Ok(values.clone()),
        Some(_) => Err(failed("`values` ist ein Objekt aus Feld und Wert.")),
    }
}

fn size_of(format: &str) -> [u32; 2] {
    match format {
        "1:1" => [1080, 1080],
        "4:5" => [1080, 1350],
        "16:9" => [1920, 1080],
        _ => [1080, 1920],
    }
}

fn pictures(project: &Project) -> Vec<ItemId> {
    let shown =
        |item: &&Item| matches!(&item.kind, ItemKind::Footage(f) if f.has_video && !f.missing) && item.dimensions().is_some_and(|(w, h)| w > 0 && h > 0);
    project.items.values().filter(shown).map(|item| item.id).collect()
}

fn suggested(s: &Session, addon: &Addon, host: Option<ItemId>) -> Map<String, Value> {
    let mut map = Map::new();
    let selected = s.state.project_selection.iter().copied();
    let layers = s.active_comp().into_iter().flat_map(|comp| s.state.selected_layers.iter().filter_map(move |id| comp.layer(*id)?.source.item()));
    let known = pictures(&s.project);
    let mut chosen: Vec<ItemId> = selected.chain(layers).filter(|item| known.contains(item)).collect();
    chosen.extend(known.iter().copied());
    let mut seen = std::collections::HashSet::new();
    chosen.retain(|item| seen.insert(*item));
    let mut next = chosen.iter().copied();
    for field in &addon.fields {
        match field.kind {
            FieldKind::Media if field.required => {
                if let Some(item) = next.next() {
                    map.insert(field.id.clone(), json!(item.0));
                }
            }
            FieldKind::MediaList => {
                let items: Vec<u64> = chosen.iter().take(field.max_items.unwrap_or(1).min(6)).map(|item| item.0).collect();
                map.insert(field.id.clone(), json!(items));
            }
            FieldKind::List if field.source.as_deref() == Some("subtitles") => {
                if let Some(cues) = host.and_then(|host| subtitles::cues(&s.project, host)) {
                    map.insert(field.id.clone(), cues);
                }
            }
            _ => {}
        }
    }
    map
}

fn plan(s: &Session, addon: &'static Addon, given: &Map<String, Value>, found: Option<&Existing>, place: Option<Place>) -> Result<Plan> {
    let stored = found.map_or_else(|| suggested(s, addon, place.map(|place| place.comp)), |found| found.source.values.clone());
    let mut wanted = given.clone();
    if found.is_none() && place.is_none() && given.get("format").is_none_or(|format| *format == "fit") {
        wanted.insert("format".into(), json!(FALLBACK_FORMAT));
    }
    let values = Values::read(addon, &wanted, Some(&stored), &s.project).map_err(failed)?;
    if found.is_some_and(|found| !found.users.is_empty()) && stored.get("format").and_then(Value::as_str) != Some(values.text("format")) {
        return Err(failed("Das Format bleibt, solange das Add-on in einem Video liegt."));
    }
    let mut notes = Vec::new();
    let overlay = values.text("format") == "fit";
    let place = place.filter(|_| overlay);
    let own = found.map(|found| found.comp);
    if let Some(outer) = own.or(place.map(|place| place.comp)) {
        for field in addon.fields.iter().filter(|field| matches!(field.kind, FieldKind::Media | FieldKind::MediaList)) {
            let used = values.picture(&field.id).into_iter().chain(values.pictures(&field.id));
            if used.into_iter().any(|item| s.project.comp_contains(item, outer)) {
                return Err(failed(format!("„{}“: Ein Video kann sich nicht selbst enthalten.", field.label)));
            }
        }
    }
    let host = place.map(|place| place.comp).or(own.filter(|_| overlay)).and_then(|comp| s.project.comp(comp));
    if values.has("font") && l8engine_text::resolve(values.text("font"), "Bold").missing {
        notes.push(format!("Die Schrift „{}“ fehlt auf diesem Rechner. Bis sie da ist, erscheint eine ähnliche.", values.text("font")));
    }
    let (size, rate, whole) = host.map_or_else(
        || (size_of(values.text("format")), NEW_RATE, values.number("duration")),
        |comp| ([comp.width, comp.height], comp.frame_rate, comp.duration.seconds()),
    );
    Ok(Plan { addon, values, size, rate, place, whole, overlay, notes })
}

fn starting(s: &Session, addon: &Addon, host: ItemId, p: &Value) -> f64 {
    let length = s.project.comp(host).map_or(0.0, |comp| comp.duration.seconds());
    let usual = addon.fields.iter().find(|field| field.id == "duration").and_then(|field| field.default.as_f64());
    let lasts = p.pointer("/values/duration").and_then(Value::as_f64).or(usual).unwrap_or(0.0);
    match (addon.span, f_p(p, "at")) {
        (Span::Whole | Span::Cues, _) => 0.0,
        (_, Some(at)) => at.clamp(0.0, 86_400.0),
        (Span::End, None) => (length - lasts).max(0.0),
        (Span::Own, None) => s.time_of(host).seconds(),
    }
}

fn construct(s: &Session, project: &mut Project, plan: &Plan) -> Result<Built> {
    let sound = sound::listen(s, &plan.values, plan.place.map(|place| place.comp), plan.place.map_or(0.0, |place| place.start));
    let run = builder(&plan.addon.id).ok_or_else(|| failed(format!("„{}“ ist nicht verfügbar.", plan.addon.name)))?;
    let mut stage = Stage::new(project, plan.size, plan.rate, plan.overlay);
    stage.whole = plan.whole;
    let seconds = run(&mut stage, &plan.values, &sound).map_err(failed)?;
    let notes = plan.notes.iter().cloned().chain(sound.note.map(String::from)).chain(std::mem::take(&mut stage.notes)).collect();
    let entrances = std::mem::take(&mut stage.entrances);
    let background = if plan.values.has("background") { plan.values.color("background") } else { stage::INK };
    let comp = stage.finish(seconds, background);
    Ok(Built { seconds: comp.duration.seconds(), comp, notes, entrances })
}

fn title(addon: &Addon, values: &Map<String, Value>) -> String {
    let first = addon.fields.iter().find(|field| !field.more && matches!(field.kind, FieldKind::Text | FieldKind::LongText));
    let words = first.and_then(|field| values.get(&field.id)?.as_str()).map(|text| words::tidy(text).replace('\n', " ")).unwrap_or_default();
    let short: String = words.chars().take(NAME_CHARS).collect();
    match (short.trim(), words.chars().count() > NAME_CHARS) {
        ("", _) => addon.name.clone(),
        (short, true) => format!("{} · {short}…", addon.name),
        (short, false) => format!("{} · {short}", addon.name),
    }
}

fn is_automatic(name: &str, title: &str) -> bool {
    let number = |rest: &str| rest.strip_prefix(" (").and_then(|rest| rest.strip_suffix(')')).is_some_and(|number| number.parse::<u32>().is_ok());
    name.strip_prefix(title).is_some_and(|rest| rest.is_empty() || number(rest))
}

fn free_name(project: &Project, title: &str, own: Option<ItemId>) -> String {
    let taken = |name: &str| project.items.values().any(|item| item.name == name && Some(item.id) != own);
    (2..).map(|number| format!("{title} ({number})")).find(|name| !taken(name)).filter(|_| taken(title)).unwrap_or_else(|| title.into())
}

fn rebuilt(old: &Comp, new: Comp, values: &Map<String, Value>) -> Comp {
    let same_ground = old.addon.as_ref().is_some_and(|addon| addon.values.get("background") == values.get("background"));
    Comp {
        width: new.width,
        height: new.height,
        frame_rate: new.frame_rate,
        duration: new.duration,
        work_area: new.work_area,
        background: if same_ground { old.background } else { new.background },
        layers: new.layers,
        timeline_tracks: vec![],
        clip_groups: vec![],
        essential: None,
        ..old.clone()
    }
}

fn enter(s: &mut Session, comp: ItemId, entrances: Vec<Entrance>) -> Result<()> {
    for Entrance { layer, preset, options } in entrances {
        let mut params = json!({"comp": comp.0, "layers": [layer.0], "preset": preset});
        if let (Some(params), Some(options)) = (params.as_object_mut(), options.as_object()) {
            params.extend(options.clone());
        }
        s.execute("motion.apply", params)?;
    }
    Ok(())
}

fn generate(s: &mut Session, plan: &Plan, found: Option<&Existing>) -> Result<Made> {
    let missing = plan.values.missing(plan.addon);
    if !missing.is_empty() {
        return Err(failed(format!("Es fehlt noch: {}.", missing.join(", "))));
    }
    let mut project = (*s.project).clone();
    let built = construct(s, &mut project, plan)?;
    let Built { mut comp, seconds, notes, entrances } = built;
    let values = plan.values.map();
    let mut name = title(plan.addon, values);
    if let Some(found) = found {
        comp = rebuilt(&found.before, comp, values);
        if !is_automatic(&found.name, &title(plan.addon, &found.source.values)) {
            name.clone_from(&found.name);
        }
    }
    let target = found.filter(|found| !found.shared).map(|found| found.comp);
    let id = s.edit(&plan.addon.name, None, |current, _| {
        *current = project;
        if let Some(id) = target {
            *current.comp_mut(id).ok_or(EngineError::NoComp)? = comp;
            let free = if name == found.map_or("", |found| found.name.as_str()) { name } else { free_name(current, &name, Some(id)) };
            if let Some(item) = current.item_mut(id) {
                item.name = free;
            }
            return Ok(id);
        }
        let name = free_name(current, &name, None);
        let parent = plan.place.map(|_| current.folder_named(FOLDER).unwrap_or_else(|| current.add_item(FOLDER, Label::Yellow, None, ItemKind::Folder)));
        Ok(current.add_item(&name, Label::Sandstone, parent, ItemKind::Comp(Arc::new(comp))))
    })?;
    enter(s, id, entrances)?;
    s.edit(&plan.addon.name, None, |current, _| {
        let comp = current.comp_mut(id).ok_or(EngineError::NoComp)?;
        let media =
            plan.addon.fields.iter().filter(|field| matches!(field.kind, FieldKind::Media | FieldKind::MediaList)).map(|field| field.id.clone()).collect();
        comp.set_addon(AddonSource { id: plan.addon.id.clone(), values: values.clone(), media, print: 0 });
        Ok(())
    })?;
    Ok(Made { comp: id, seconds, notes })
}

pub(super) fn lasts_forever(project: &Project, layer: &Layer) -> bool {
    match layer.source {
        LayerSource::Comp { .. } => false,
        LayerSource::Footage { item } => project.item(item).is_some_and(|item| item.duration().is_none()),
        _ => true,
    }
}

fn lengthen(project: &mut Project, host: ItemId, end: Tick) -> Result<()> {
    let comp = project.comp(host).ok_or(EngineError::NoComp)?;
    let old = comp.duration;
    if end <= old {
        return Ok(());
    }
    let growing: Vec<LayerId> = comp
        .layers
        .iter()
        .filter(|layer| layer.in_point <= Tick::ZERO && (old..end).contains(&layer.out_point) && lasts_forever(project, layer))
        .map(|layer| layer.id)
        .collect();
    let comp = project.comp_mut(host).ok_or(EngineError::NoComp)?;
    if comp.work_area.1 == old {
        comp.work_area.1 = end;
    }
    comp.duration = end;
    for layer in comp.layers.iter_mut_where(|layer| growing.contains(&layer.id)) {
        layer.out_point = end;
    }
    Ok(())
}

pub(super) fn reach(s: &mut Session, host: ItemId, layers: &[LayerId]) -> Result<()> {
    let comp = s.project.comp(host).ok_or(EngineError::NoComp)?;
    let before = comp.duration;
    let end = comp.layers.iter().filter(|layer| layers.contains(&layer.id)).map(|layer| layer.out_point).max().unwrap_or(before);
    s.edit("Extend Composition", None, |project, _| lengthen(project, host, end))?;
    follow(s, host, before, &mut vec![])
}

pub(super) fn follow(s: &mut Session, host: ItemId, before: Tick, notes: &mut Vec<String>) -> Result<()> {
    let Some(comp) = s.project.comp(host).filter(|comp| comp.duration != before) else { return Ok(()) };
    let whole = comp.layers.iter().filter(|layer| layer.out_point == before).filter_map(|layer| {
        let own = s.project.comp(layer.source.item()?)?;
        let addon = catalog::find(&own.addon.as_ref()?.id).filter(|addon| addon.span == Span::Whole)?;
        Some((layer.id, addon.name.clone(), own.addon_edited()))
    });
    for (layer, name, edited) in whole.collect::<Vec<_>>() {
        if edited {
            notes.push(format!("„{name}“ endet noch am alten Schluss, weil du es von Hand geändert hast."));
        } else {
            update(s, &json!({"comp": host.0, "layer": layer.0, "extend": false}))?;
        }
    }
    Ok(())
}

fn insert(s: &mut Session, made: &Made, place: Place, extend: bool, hidden: &[LayerId]) -> Result<LayerId> {
    s.edit("Add-on", None, |project, state| {
        let host = project.comp(place.comp).ok_or(EngineError::NoComp)?.clone();
        let item = project.item(made.comp).ok_or(EngineError::NoComp)?.clone();
        let (size, length) = item.as_comp().map_or(((1, 1), Tick::ZERO), |comp| ((comp.width, comp.height), comp.duration));
        let start = host.frame_rate.snap_nearest(Tick::from_seconds_f64(place.start));
        let mut layer = build::layer(project, &host, &item.name, LayerSource::Comp { item: made.comp }, size, None);
        layer.name.clone_from(&item.name);
        layer.start_time = start;
        layer.in_point = start;
        layer.out_point = start + length;
        let id = layer.id;
        if extend {
            lengthen(project, place.comp, start + length)?;
        }
        let comp = project.comp_mut(place.comp).ok_or(EngineError::NoComp)?;
        for layer in comp.layers.iter_mut_where(|layer| hidden.contains(&layer.id)) {
            layer.switches.video = false;
        }
        comp.layers.insert(0, layer);
        state.selected_layers = vec![id];
        state.selected_props.clear();
        state.selected_keys.clear();
        Ok(id)
    })
}

fn describe(made: &Made, plan: &Plan, layer: Option<LayerId>) -> Value {
    json!({
        "id": plan.addon.id,
        "name": plan.addon.name,
        "comp": made.comp.0,
        "layer": layer.map(|layer| layer.0),
        "start": plan.place.map_or(0.0, |place| place.start),
        "duration": made.seconds,
        "notes": made.notes,
    })
}

fn host_p(s: &Session, p: &Value) -> Result<Option<ItemId>> {
    if p.get("comp").is_some_and(|comp| !comp.is_null()) { comp_id(s, p).map(Some) } else { Ok(s.active_comp_id()) }
}

fn create(s: &mut Session, p: &Value) -> Result<Value> {
    let addon = addon_p(p)?;
    let place = host_p(s, p)?.map(|comp| Place { comp, start: starting(s, addon, comp, p) });
    let mut plan = plan(s, addon, &values_p(p)?, None, place)?;
    let (hidden, left) =
        plan.place.filter(|_| addon.span == Span::Cues).map(|place| subtitles::replaced(&s.project, place.comp, &plan.values)).unwrap_or_default();
    if !hidden.is_empty() {
        plan.notes.push("Die einfachen Untertitel sind jetzt ausgeblendet.".into());
    }
    if left > 0 {
        plan.notes.push(format!("{left} einfache Untertitel bleiben sichtbar, weil sie nicht im Add-on sind."));
    }
    grouped(s, &format!("Add-on: {}", addon.name), |s| {
        let mut made = generate(s, &plan, None)?;
        let Some(place) = plan.place else {
            s.open_comp(made.comp);
            s.state.selected_layers.clear();
            return Ok(describe(&made, &plan, None));
        };
        let before = s.project.comp(place.comp).map_or(Tick::ZERO, |comp| comp.duration);
        let layer = insert(s, &made, place, b_p(p, "extend").unwrap_or(true), &hidden)?;
        follow(s, place.comp, before, &mut made.notes)?;
        Ok(describe(&made, &plan, Some(layer)))
    })
}

#[derive(Clone, Copy, Debug)]
struct User {
    host: ItemId,
    layer: LayerId,
    start: Tick,
    span: [Tick; 2],
}

struct Existing {
    comp: ItemId,
    name: String,
    before: Comp,
    source: AddonSource,
    edited: bool,
    users: Vec<User>,
    shared: bool,
}

impl Existing {
    fn place(&self) -> Option<Place> {
        self.users.first().map(|user| Place { comp: user.host, start: user.start.seconds() })
    }
}

fn users(project: &Project, comp: ItemId) -> Vec<User> {
    let used = |layer: &&Layer| layer.source.item() == Some(comp);
    let user = |host: ItemId, layer: &Layer| {
        let mut span = [layer.in_point, layer.out_point].map(|time| layer.layer_time(time));
        span.sort();
        User { host, layer: layer.id, start: layer.start_time, span }
    };
    project.comps().flat_map(|(host, c)| c.layers.iter().filter(used).map(move |layer| user(*host, layer))).collect()
}

fn cut_parts(own: User, mut others: Vec<User>) -> Vec<User> {
    others.retain(|user| user.host == own.host && user.layer != own.layer);
    others.sort_by_key(|user| (user.start - own.start).0.abs());
    let apart = |a: &User, b: &User| a.span[1] <= b.span[0] || b.span[1] <= a.span[0];
    others.into_iter().fold(vec![own], |mut parts, user| {
        if parts.iter().all(|part| apart(part, &user)) {
            parts.push(user);
        }
        parts
    })
}

fn existing(s: &Session, p: &Value) -> Result<Option<Existing>> {
    let source = |host: ItemId, layer: LayerId| s.project.comp(host)?.layer(layer)?.source.item().map(|item| (item, Some((host, layer))));
    let target = if p.get("layer").is_some_and(|layer| !layer.is_null()) {
        let (host, layer) = layer_p(s, p, "addon.update")?;
        source(host, layer)
    } else if p.get("comp").is_some_and(|comp| !comp.is_null()) {
        Some((comp_id(s, p)?, None))
    } else {
        let selected = s.active_comp_id().and_then(|host| source(host, *s.state.selected_layers.first()?));
        selected.filter(|(item, _)| s.project.comp(*item).is_some_and(|comp| comp.addon.is_some())).or(s.active_comp_id().map(|comp| (comp, None)))
    };
    let Some((comp, chosen)) = target else { return Ok(None) };
    let Some(before) = s.project.comp(comp).cloned() else { return Ok(None) };
    let Some(source) = before.addon.as_deref().cloned() else { return Ok(None) };
    let name = s.project.item(comp).map(|item| item.name.clone()).unwrap_or_default();
    let mut users = users(&s.project, comp);
    let all = users.len();
    if let Some(own) = chosen.and_then(|(host, layer)| users.iter().find(|user| (user.host, user.layer) == (host, layer)).copied()) {
        users = cut_parts(own, users);
    }
    Ok(Some(Existing { comp, name, edited: before.addon_edited(), before, source, shared: users.len() < all, users }))
}

fn recentre(layer: &mut Layer, before: [f64; 2], after: [f64; 2]) {
    let old = before.map(|side| side / 2.0);
    let shift = [after[0] / 2.0 - old[0], after[1] / 2.0 - old[1]];
    let centred = |value: &l8engine_keyframe::Value| (0..2).all(|axis| (value.as_vec3()[axis] - old[axis]).abs() < 0.5);
    for name in ["transform/anchor", "transform/position"] {
        let Some(property) = layer.props.prop_mut(name) else { continue };
        if name == "transform/position" && !(property.keys.is_empty() && centred(&property.value)) {
            continue;
        }
        for value in std::iter::once(&mut property.value).chain(property.keys.iter_mut().map(|key| &mut key.value)) {
            let [x, y, z] = value.as_vec3();
            *value = l8engine_keyframe::Value::Vec3([x + shift[0], y + shift[1], z]);
        }
    }
}

fn refit(project: &mut Project, user: User, found: &Existing, made: ItemId, extend: bool) -> Result<()> {
    let item = project.item(made).ok_or(EngineError::NoComp)?;
    let (name, after) = (item.name.clone(), item.as_comp().ok_or(EngineError::NoComp)?);
    let (length, size) = (after.duration, [after.width, after.height].map(f64::from));
    let Some(host) = project.comp_mut(user.host) else { return Ok(()) };
    let rate = host.frame_rate;
    let Some(layer) = host.layer_mut(user.layer) else { return Ok(()) };
    layer.source = LayerSource::Comp { item: made };
    if layer.name == found.name {
        layer.name = name;
    }
    recentre(layer, [found.before.width, found.before.height].map(f64::from), size);
    let off = (layer.out_point - layer.comp_time(found.before.duration)).0.abs();
    if layer.stretch <= 0.0 || off > rate.frame_duration().0 / 2 {
        return Ok(());
    }
    let end = rate.snap_nearest(layer.comp_time(length));
    layer.out_point = end.max(layer.in_point + rate.frame_duration());
    if extend { lengthen(project, user.host, end) } else { Ok(()) }
}

fn update(s: &mut Session, p: &Value) -> Result<Value> {
    let found = existing(s, p)?.ok_or_else(|| failed("Hier ist kein Add-on. Wähle seine Ebene aus oder nenne `layer`."))?;
    let addon = catalog::find(&found.source.id).ok_or_else(|| failed(format!("Das Add-on „{}“ gibt es in dieser Version nicht.", found.source.id)))?;
    let mut plan = plan(s, addon, &values_p(p)?, Some(&found), found.place())?;
    if found.edited {
        plan.notes.push("Eigene Änderungen an den Ebenen dieses Add-ons wurden ersetzt.".into());
    }
    if found.shared {
        plan.notes.push("Nur diese Kopie wurde geändert.".into());
    }
    let extend = b_p(p, "extend").unwrap_or(true);
    let host = found.users.first().map(|user| user.host);
    let lasted = host.and_then(|host| s.project.comp(host)).map_or(Tick::ZERO, |comp| comp.duration);
    grouped(s, &format!("Add-on: {}", addon.name), |s| {
        let mut made = generate(s, &plan, Some(&found))?;
        s.edit("Add-on", None, |project, _| found.users.iter().try_for_each(|user| refit(project, *user, &found, made.comp, extend)))?;
        if let Some(host) = host {
            follow(s, host, lasted, &mut made.notes)?;
        }
        Ok(describe(&made, &plan, found.users.first().map(|user| user.layer)))
    })
}

fn is_complete(project: &Project, source: &AddonSource) -> bool {
    catalog::find(&source.id)
        .is_some_and(|addon| Values::read(addon, &Map::new(), Some(&source.values), project).is_ok_and(|values| values.missing(addon).is_empty()))
}

pub(super) fn adapts(project: &Project, layer: &Layer) -> bool {
    let Some(own) = layer.source.item().and_then(|item| project.comp(item)) else { return false };
    let Some(source) = own.addon.as_deref().filter(|source| source.values.get("format").is_some_and(|format| format == "fit")) else { return false };
    let still = |name: &str, wanted: [f64; 2]| {
        layer.props.prop(name).filter(|property| property.keys.is_empty()).is_some_and(|property| {
            let value = property.value.as_vec3();
            (value[0] - wanted[0]).abs() < 0.5 && (value[1] - wanted[1]).abs() < 0.5
        })
    };
    let centre = [f64::from(own.width) / 2.0, f64::from(own.height) / 2.0];
    still("transform/position", centre) && still("transform/scale", [100.0, 100.0]) && !own.addon_edited() && is_complete(project, source)
}

pub(super) fn take_format(comp: &mut Comp) {
    let size = [comp.width, comp.height];
    let format = ["9:16", "4:5", "1:1", "16:9"].into_iter().find(|format| size_of(format) == size);
    if let (Some(addon), Some(format)) = (&mut comp.addon, format)
        && addon.values.get("format").is_some_and(|format| format != "fit")
    {
        addon.values.insert("format".into(), json!(format));
    }
}

pub(super) fn fit_into(s: &mut Session, host: ItemId) -> Result<()> {
    let layers: Vec<LayerId> =
        s.project.comp(host).into_iter().flat_map(|comp| comp.layers.iter()).filter(|layer| adapts(&s.project, layer)).map(|layer| layer.id).collect();
    layers.into_iter().try_for_each(|layer| update(s, &json!({"comp": host.0, "layer": layer.0, "extend": false})).map(|_| ()))
}

fn read(s: &mut Session, p: &Value) -> Result<Value> {
    if str_p(p, "id").is_some() {
        let addon = addon_p(p)?;
        let place = host_p(s, p)?.map(|comp| Place { comp, start: starting(s, addon, comp, p) });
        let plan = plan(s, addon, &Map::new(), None, place)?;
        return Ok(
            json!({"id": addon.id, "name": addon.name, "values": plan.values.map(), "missing": plan.values.missing(addon), "comp": null, "layer": null, "edited": false, "placed": false}),
        );
    }
    let Some(found) = existing(s, p)? else { return Ok(Value::Null) };
    let addon = catalog::find(&found.source.id);
    let values = addon.map(|addon| Values::read(addon, &Map::new(), Some(&found.source.values), &s.project).map_err(failed)).transpose()?;
    Ok(json!({
        "id": found.source.id,
        "name": addon.map(|addon| addon.name.as_str()),
        "values": values.as_ref().map_or(&found.source.values, Values::map),
        "missing": addon.zip(values.as_ref()).map(|(addon, values)| values.missing(addon)).unwrap_or_default(),
        "comp": found.comp.0,
        "layer": found.users.first().map(|user| user.layer.0),
        "edited": found.edited,
        "placed": !found.users.is_empty(),
    }))
}

fn list(_: &mut Session, p: &Value) -> Result<Value> {
    if str_p(p, "id").is_some() {
        return serde_json::to_value(addon_p(p)?).map_err(|error| failed(error.to_string()));
    }
    let category = str_p(p, "category").map(catalog::fold);
    let found = catalog::search(str_p(p, "search").unwrap_or_default())
        .into_iter()
        .filter(|addon| category.as_ref().is_none_or(|c| catalog::fold(&addon.category) == *c));
    if b_p(p, "fields").unwrap_or(false) {
        return serde_json::to_value(found.collect::<Vec<_>>()).map_err(|error| failed(error.to_string()));
    }
    Ok(found
        .map(|addon| {
            let fields: Vec<&str> = addon.fields.iter().map(|field| field.id.as_str()).collect();
            let required: Vec<&str> = addon.fields.iter().filter(|field| field.required).map(|field| field.id.as_str()).collect();
            json!({"id": addon.id, "name": addon.name, "category": addon.category, "description": addon.description, "required": required, "fields": fields})
        })
        .collect())
}

pub struct Preview {
    pub session: Session,
    pub comp: ItemId,
    pub size: [u32; 2],
    pub seconds: f64,
    pub times: Vec<f64>,
    pub rate: f64,
    pub shown: &'static str,
    pub safe: [f64; 4],
    pub start: f64,
    pub over: f64,
    pub notes: Vec<String>,
    pub missing: Vec<String>,
    pub behind: Option<(ItemId, f64)>,
}

pub fn scratch(s: &Session) -> Session {
    Session {
        project: s.project.clone(),
        saved_project: s.saved_project.clone(),
        state: s.state.clone(),
        footage: s.footage.clone(),
        expr: s.expr.clone(),
        accel: s.accel.clone(),
        prefs: s.prefs.clone(),
        ..Default::default()
    }
}

fn sampled(seconds: f64, lapse: bool) -> Vec<f64> {
    if lapse {
        return (0..LAPSE_FRAMES).map(|index| seconds * index as f64 / LAPSE_FRAMES as f64).collect();
    }
    let count = |length: f64| (length * PREVIEW_RATE).ceil().max(1.0) as usize;
    let steps = |from: f64, length: f64| (0..count(length)).map(move |index| from + index as f64 / PREVIEW_RATE);
    if seconds <= PREVIEW_SECONDS {
        return steps(0.0, seconds).collect();
    }
    let half = PREVIEW_SECONDS / 2.0;
    steps(0.0, half).chain(steps(seconds - half, half)).collect()
}

pub fn preview(mut session: Session, p: &Value) -> Result<Preview> {
    let s = &mut session;
    let given = values_p(p)?;
    let (addon, place, found) = if str_p(p, "id").is_some() {
        let addon = addon_p(p)?;
        (addon, host_p(s, p)?.map(|comp| Place { comp, start: starting(s, addon, comp, p) }), None)
    } else {
        let found = existing(s, p)?.ok_or_else(|| failed("Hier ist kein Add-on."))?;
        let addon = catalog::find(&found.source.id).ok_or_else(|| failed("Dieses Add-on gibt es in dieser Version nicht."))?;
        (addon, found.place(), Some(found))
    };
    let plan = plan(s, addon, &given, found.as_ref(), place)?;
    let missing = plan.values.missing(addon);
    let text_missing =
        addon.fields.iter().any(|field| field.required && missing.contains(&field.label) && !matches!(field.kind, FieldKind::Media | FieldKind::MediaList));
    if text_missing {
        return Err(failed(format!("Es fehlt noch: {}.", missing.join(", "))));
    }
    let mut project = (*s.project).clone();
    let Built { comp, seconds, notes, entrances } = construct(s, &mut project, &plan)?;
    if let Some(place) = plan.place {
        let mut hidden: Vec<LayerId> = found.iter().flat_map(|found| found.users.iter().map(|user| user.layer)).collect();
        if addon.span == Span::Cues {
            hidden.extend(subtitles::replaced(&project, place.comp, &plan.values).0);
        }
        if let Some(host) = project.comp_mut(place.comp) {
            for layer in host.layers.iter_mut_where(|layer| hidden.contains(&layer.id)) {
                layer.switches.video = false;
            }
        }
    }
    let id = project.add_item("Vorschau", Label::None, None, ItemKind::Comp(Arc::new(comp)));
    s.project = Arc::new(project);
    enter(s, id, entrances)?;
    let [width, height] = plan.size.map(f64::from);
    let safe = stage::safe_area(width, height);
    let start = plan.place.map_or(0.0, |place| place.start.max(0.0));
    let over = plan.place.map_or(0.0, |place| (place.start + seconds - plan.whole).max(0.0));
    Ok(Preview {
        comp: id,
        size: plan.size,
        seconds,
        times: sampled(seconds, addon.span == Span::Whole),
        rate: PREVIEW_RATE,
        shown: match addon.span {
            Span::Whole => "lapse",
            _ if seconds > PREVIEW_SECONDS => "ends",
            _ => "all",
        },
        safe: [safe.x / width, safe.y / height, safe.right() / width, safe.bottom() / height],
        start,
        over: if over < plan.rate.frame_duration().seconds() / 2.0 { 0.0 } else { over },
        notes,
        missing,
        behind: plan.place.map(|place| (place.comp, start)),
        session,
    })
}

pub fn of_layer(project: &Project, layer: &Layer) -> Value {
    match layer.source {
        LayerSource::Comp { item } => project.comp(item).map_or(Value::Null, summary),
        _ => Value::Null,
    }
}

pub fn summary(comp: &Comp) -> Value {
    comp.addon.as_ref().map_or(Value::Null, |addon| json!({"id": addon.id, "name": catalog::find(&addon.id).map(|found| found.name.as_str())}))
}

pub fn specs() -> Vec<CommandSpec> {
    vec![
        query!(
            "addon.list",
            "Add-ons für Kurzvideos",
            "{search?: German or English words, category?: Text|Zahlen|Bilder|Mitmachen, id? (one add-on with all its fields, choices, limits and defaults), fields?: true (all details of every hit)} ready-made social video effects: marker running over text, karaoke captions, beat words, ticker, counter, bars, progress bar, poll, chat, comment, end card, before/after slider, image carousel, detail zoom",
            list
        ),
        cmd!(
            "addon.create",
            "Add-on einfügen",
            [],
            None,
            "{id (see addon.list), values?: {field: value} (missing fields use good defaults; media fields take project item ids or names; format: fit = into the open composition, 9:16|4:5|1:1|16:9 = new composition), comp? (target composition), at?: s (start, default playhead), extend?: true (lengthen a composition that is too short)|false} → {comp, layer, start, duration, notes}; one undo step, normal editable layers",
            always,
            create
        ),
        cmd!(
            "addon.update",
            "Add-on ändern",
            [],
            None,
            "{layer? (the add-on's layer)|comp? (the add-on's own composition), values: {field: value} (only what changes), extend?: true|false} rebuilds the add-on in place; default: the selected layer. A duplicated add-on becomes independent when changed by `layer`; the format of an add-on inside a video is fixed",
            always,
            update
        ),
        query!(
            "addon.read",
            "Add-on lesen",
            "{layer?|comp?|id? (suggested values for a new one: subtitles, pictures of the project)} → {id, values, comp, layer, edited: layers were changed by hand} or null",
            read
        ),
    ]
}

#[cfg(test)]
mod strips;
#[cfg(test)]
mod tests;
