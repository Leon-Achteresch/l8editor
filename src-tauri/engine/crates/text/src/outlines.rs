use std::cell::Cell;
use std::collections::HashMap;
use std::hash::Hash;
use std::sync::Arc;

use kurbo::BezPath;
use skrifa::instance::{LocationRef, Size};
use skrifa::outline::DrawSettings;
use skrifa::raw::TableProvider;
use skrifa::raw::ps::cff::CffFontRef;
use skrifa::raw::ps::cff::blend::BlendState;
use skrifa::raw::ps::cff::dict::{self, Entry};
use skrifa::raw::ps::cff::index::Index;
use skrifa::raw::ps::cs::{self, CharstringContext, CharstringKind, CommandSink};
use skrifa::raw::ps::error::Error;
use skrifa::raw::tables::glyf::{Glyf, Glyph};
use skrifa::raw::tables::gvar::Gvar;
use skrifa::raw::tables::loca::Loca;
use skrifa::raw::types::Fixed;
use skrifa::{FontRef, GlyphId, MetadataProvider};

use crate::Pen;

const MOST_GLYPH_WORK: u64 = 1_000_000;
const MOST_GLYPH_POINTS: u64 = 250_000;
const MOST_TEXT_WORK: u64 = 20_000_000;
const PART_WORK: u64 = 64;
const DEEPEST_NESTING: usize = 32;
const MOST_AXES: u16 = 128;
const REGION_WORK: u64 = 8;
const CHARSTRING_BLENDS: [u8; 2] = [15, 16];
const DICT_BLENDS: [u8; 2] = [22, 23];
const KEPT_ELEMENTS: usize = 4_000_000;
const KEPT_OUTLINES: usize = 50_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refusal {
    Unusable,
    TextIsFull,
}

thread_local! {
    static LEFT: Cell<Option<u64>> = const { Cell::new(None) };
}

fn with_left<R>(left: Option<u64>, work: impl FnOnce() -> R) -> R {
    struct Restore(Option<u64>);
    impl Drop for Restore {
        fn drop(&mut self) {
            LEFT.set(self.0);
        }
    }
    let _restore = Restore(LEFT.replace(left));
    work()
}

pub fn within_text<R>(work: impl FnOnce() -> R) -> R {
    if LEFT.get().is_some() { work() } else { with_left(Some(MOST_TEXT_WORK), work) }
}

pub(crate) fn apart_from_text<R>(work: impl FnOnce() -> R) -> R {
    with_left(None, work)
}

pub(crate) fn text_is_full() -> bool {
    LEFT.get() == Some(0)
}

fn spend(work: u64) -> bool {
    let Some(left) = LEFT.get() else { return true };
    LEFT.set(Some(left.saturating_sub(work)));
    work <= left
}

pub fn outline(font: &FontRef<'_>, glyph: GlyphId, location: LocationRef<'_>) -> Result<BezPath, Refusal> {
    if text_is_full() {
        return Err(Refusal::TextIsFull);
    }
    let mut meter = Meter::new(MOST_GLYPH_POINTS, MOST_GLYPH_WORK);
    let fits = meter.add_glyph(font, glyph, location).is_some();
    if !spend(meter.work.max(PART_WORK)) {
        return Err(Refusal::TextIsFull);
    }
    let drawn = fits.then(|| font.outline_glyphs().get(glyph)).flatten().ok_or(Refusal::Unusable)?;
    let mut pen = Pen(BezPath::new());
    drawn.draw(DrawSettings::unhinted(Size::unscaled(), location), &mut pen).map_err(|_| Refusal::Unusable)?;
    Ok(pen.0)
}

pub(crate) struct Meter {
    most_points: u64,
    most_work: u64,
    pub points: u64,
    work: u64,
}

impl Meter {
    pub fn new(most_points: u64, most_work: u64) -> Meter {
        Meter { most_points, most_work, points: 0, work: 0 }
    }

    fn add(&mut self, points: u64, work: u64) -> Option<()> {
        self.points = self.points.saturating_add(points);
        self.work = self.work.saturating_add(work);
        (self.points <= self.most_points && self.work <= self.most_work).then_some(())
    }

    pub fn add_glyph(&mut self, font: &FontRef<'_>, glyph: GlyphId, location: LocationRef<'_>) -> Option<()> {
        let base = Base::new(font, location)?;
        let composed = font.varc().and_then(|varc| varc.coverage()).is_ok_and(|coverage| coverage.get(glyph).is_some());
        if composed { None } else { self.base(&base, glyph) }
    }

    fn base(&mut self, base: &Base<'_>, glyph: GlyphId) -> Option<()> {
        if let Some(shapes) = &base.quadratic {
            self.quadratic(shapes, glyph, 0)?;
        }
        match &base.cubic {
            Some(cff) => self.cubic(cff, glyph, base.location),
            None => Some(()),
        }
    }

    fn quadratic(&mut self, shapes: &Shapes<'_>, glyph: GlyphId, depth: usize) -> Option<()> {
        let (variations, reading) = shapes.variations(glyph);
        self.add(0, PART_WORK + reading)?;
        if depth > DEEPEST_NESTING {
            return Some(());
        }
        match shapes.loca.get_glyf(glyph, &shapes.glyf) {
            Ok(Some(Glyph::Simple(simple))) => {
                let points = simple.num_points() as u64;
                self.add(points, points * (1 + variations))
            }
            Ok(Some(Glyph::Composite(composite))) => {
                self.add(0, variations * PART_WORK)?;
                composite.component_glyphs_and_flags().try_for_each(|(part, _)| {
                    self.add(0, variations)?;
                    self.quadratic(shapes, part.into(), depth + 1)
                })
            }
            _ => Some(()),
        }
    }

    fn cubic(&mut self, cubic: &Cubic<'_>, glyph: GlyphId, location: LocationRef<'_>) -> Option<()> {
        self.add(0, cubic.setup)?;
        let Some(index) = cubic.font.subfont_index(glyph) else { return Some(()) };
        let dict = cubic.font_dict(index).unwrap_or(cubic.top);
        self.add(0, dict.len() as u64)?;
        self.add(0, cubic.work(cubic.private_dict(dict), DICT_BLENDS))?;
        let (points, work) = charstring_cost(cubic, index, glyph, location, self.most_work - self.work)?;
        self.add(points, work)
    }
}

struct Shapes<'a> {
    loca: Loca<'a>,
    glyf: Glyf<'a>,
    gvar: Option<Gvar<'a>>,
}

impl Shapes<'_> {
    fn variations(&self, glyph: GlyphId) -> (u64, u64) {
        let Some(gvar) = &self.gvar else { return (0, 0) };
        let Some(data) = gvar.data_for_gid(glyph).ok().flatten() else { return (0, 0) };
        let tuples = data.read_at::<u16>(0).map_or(0, |count| u64::from(count & 0x0FFF));
        (tuples, tuples * u64::from(gvar.axis_count()) + data.len() as u64)
    }
}

struct Base<'a> {
    quadratic: Option<Shapes<'a>>,
    cubic: Option<Cubic<'a>>,
    location: LocationRef<'a>,
}

impl<'a> Base<'a> {
    fn new(font: &FontRef<'a>, location: LocationRef<'a>) -> Option<Base<'a>> {
        let cubic = Cubic::new(font);
        let gvar = font.gvar().ok();
        let axes =
            [font.fvar().map_or(0, |table| table.axis_count()), gvar.as_ref().map_or(0, |table| table.axis_count()), cubic.as_ref().map_or(0, Cubic::axes)];
        if axes.iter().any(|&count| count > MOST_AXES) {
            return None;
        }
        let gvar = gvar.filter(|_| !location.is_default());
        let quadratic = font.loca(None).ok().zip(font.glyf().ok()).map(|(loca, glyf)| Shapes { loca, glyf, gvar });
        Some(Base { quadratic, cubic, location })
    }
}

pub(crate) fn has_usable_axes(font: &FontRef<'_>) -> bool {
    Base::new(font, LocationRef::default()).is_some()
}

struct Cubic<'a> {
    font: CffFontRef<'a>,
    top: &'a [u8],
    setup: u64,
    blending: u64,
}

impl<'a> Cubic<'a> {
    fn new(font: &FontRef<'a>) -> Option<Cubic<'a>> {
        let (data, top) = match font.cff2() {
            Ok(cff) => (cff.offset_data(), cff.top_dict_data()),
            Err(_) => font.cff().ok().and_then(|cff| Some((cff.offset_data(), cff.top_dicts().get(0).ok()?)))?,
        };
        let units = font.head().ok().map(|head| head.units_per_em().into());
        let mut cubic = Cubic { font: CffFontRef::new(data.as_bytes(), 0, units).ok()?, top, setup: top.len() as u64, blending: 0 };
        if let Some(store) = cubic.font.var_store() {
            let sets = store.item_variation_data();
            let regions = sets.iter().flatten().flatten().map(|set| u64::from(set.region_index_count())).max().unwrap_or(0);
            cubic.blending = (1 + regions) * (REGION_WORK + u64::from(cubic.axes())) / 4;
            cubic.setup += sets.len() as u64 + cubic.blending;
        }
        Some(cubic)
    }

    fn axes(&self) -> u16 {
        self.font.var_store().and_then(|store| store.variation_region_list().ok()).map_or(0, |regions| regions.axis_count())
    }

    fn work(&self, code: &[u8], blends: [u8; 2]) -> u64 {
        code.len() as u64 + code.iter().filter(|byte| blends.contains(byte)).count() as u64 * self.blending
    }

    fn font_dict(&self, index: u16) -> Option<&'a [u8]> {
        let places = dict::entries(self.top, None).filter_map(|entry| if let Ok(Entry::FdArrayOffset(place)) = entry { Some(place) } else { None });
        Index::new(self.font.data().get(places.last()?..)?, self.font.version() == 2).ok()?.get(index.into()).ok()
    }

    fn private_dict(&self, dict: &[u8]) -> &'a [u8] {
        let ranges = dict::entries(dict, None).filter_map(|entry| if let Ok(Entry::PrivateDictRange(range)) = entry { Some(range) } else { None });
        ranges.last().and_then(|range| self.font.data().get(range)).unwrap_or_default()
    }
}

struct Counted<'a> {
    cubic: &'a Cubic<'a>,
    source: (&'a [u8], &'a Index<'a>, &'a Index<'a>, &'a Index<'a>),
    points: Cell<u64>,
    left: Cell<Option<u64>>,
}

impl Counted<'_> {
    fn run<'s>(&self, code: &'s [u8]) -> Result<&'s [u8], Error> {
        self.points.set(self.points.get() + code.len() as u64);
        let left = self.left.get().and_then(|left| left.checked_sub(self.cubic.work(code, CHARSTRING_BLENDS) + PART_WORK));
        self.left.set(left);
        left.map(|_| code).ok_or(Error::CharstringNestingDepthLimitExceeded)
    }
}

impl CharstringContext for Counted<'_> {
    fn kind(&self) -> CharstringKind {
        self.source.kind()
    }

    fn seac_components(&self, base: i32, accent: i32) -> Result<[&[u8]; 2], Error> {
        let [base, accent] = self.source.seac_components(base, accent)?;
        Ok([self.run(base)?, self.run(accent)?])
    }

    fn global_subr(&self, index: i32) -> Result<&[u8], Error> {
        self.run(self.source.global_subr(index)?)
    }

    fn subr(&self, index: i32) -> Result<&[u8], Error> {
        self.run(self.source.subr(index)?)
    }
}

struct Unseen;

impl CommandSink for Unseen {
    fn move_to(&mut self, _: Fixed, _: Fixed) {}
    fn line_to(&mut self, _: Fixed, _: Fixed) {}
    fn curve_to(&mut self, _: Fixed, _: Fixed, _: Fixed, _: Fixed, _: Fixed, _: Fixed) {}
    fn close(&mut self) {}
}

fn charstring_cost(cubic: &Cubic<'_>, index: u16, glyph: GlyphId, location: LocationRef<'_>, most: u64) -> Option<(u64, u64)> {
    let cff = &cubic.font;
    let Ok(subfont) = cff.subfont(index, location.coords()) else { return Some((0, 0)) };
    let Ok(code) = cff.charstrings().get(glyph.to_u32() as usize) else { return Some((0, 0)) };
    let local = match subfont.subrs_offset() {
        0 => Index::Empty,
        offset => cff.data().get(offset as usize..).and_then(|data| Index::new(data, cff.version() == 2).ok()).unwrap_or(Index::Empty),
    };
    let source = (cff.data(), cff.charstrings(), cff.global_subrs(), &local);
    let counted = Counted { cubic, source, points: Cell::new(0), left: Cell::new(Some(most)) };
    counted.run(code).ok()?;
    let blend = cff.var_store().and_then(|store| BlendState::new(store.clone(), location.coords(), subfont.vs_index()).ok());
    let _ = cs::evaluate(&counted, blend, code, &mut Unseen);
    counted.left.get().map(|left| (counted.points.get(), most - left))
}

pub(crate) struct Outlines<K> {
    known: HashMap<K, Option<Arc<BezPath>>>,
    elements: usize,
}

impl<K> Default for Outlines<K> {
    fn default() -> Self {
        Outlines { known: HashMap::new(), elements: 0 }
    }
}

impl<K: Eq + Hash> Outlines<K> {
    pub fn get(&self, key: &K) -> Option<Option<Arc<BezPath>>> {
        self.known.get(key).cloned()
    }

    pub fn keep(&mut self, key: K, loaded: Result<BezPath, Refusal>) -> Option<Arc<BezPath>> {
        if loaded == Err(Refusal::TextIsFull) {
            return None;
        }
        let outline = loaded.ok().map(Arc::new);
        let elements = outline.as_ref().map_or(0, |path| path.elements().len());
        if self.known.len() >= KEPT_OUTLINES || self.elements + elements > KEPT_ELEMENTS {
            self.known.clear();
            self.elements = 0;
        }
        self.elements += elements;
        self.known.insert(key, outline.clone());
        outline
    }
}

#[cfg(test)]
mod tests;
