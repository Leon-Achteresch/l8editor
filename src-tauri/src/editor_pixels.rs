//! Bounded opaque RGBA packets avoid codecs, Base64 and browser image decoders.
use l8engine_automation::Backend;
use l8engine_engine::{project::ItemId, time::Tick};
use serde_json::{Value, json};

pub(super) const PREVIEW_MAX_SIDE: u32 = 960;
const PIXEL_HEADER_BYTES: usize = 12;
const PIXEL_MAGIC: u32 = 0x3846_5245;
const MAX_SAFE_FRAME_REVISION: u64 = 9_007_199_254_740_991;

#[derive(Default)]
pub struct FrameCache {
    packet: Option<Vec<u8>>,
    revision: u64,
}

impl FrameCache {
    pub fn prepare(
        &mut self,
        mut metadata: Value,
        packet: Vec<u8>,
        known_revision: Option<u64>,
    ) -> (Value, Option<Vec<u8>>) {
        if self.packet.as_ref() != Some(&packet) {
            self.packet = Some(packet);
            self.revision = self.revision.saturating_add(1).min(MAX_SAFE_FRAME_REVISION);
        }
        let reused =
            known_revision == Some(self.revision) && self.revision < MAX_SAFE_FRAME_REVISION;
        metadata["revision"] = json!(self.revision);
        metadata["reused"] = json!(reused);
        let transfer = if reused { None } else { self.packet.clone() };
        (metadata, transfer)
    }

    pub fn clear(&mut self) {
        self.packet = None;
    }
}

pub fn render(backend: &mut Backend, time: f64) -> Result<(Value, Vec<u8>), String> {
    render_sized(backend, time, PREVIEW_MAX_SIDE)
}

pub fn render_sized(
    backend: &mut Backend,
    time: f64,
    max_side: u32,
) -> Result<(Value, Vec<u8>), String> {
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let comp = session
        .resolve_comp(None)
        .map_err(|error| error.to_string())?;
    render_at(session, comp, time, max_side)
}

pub(super) fn render_comp(
    backend: &mut Backend,
    comp: u64,
    time: f64,
) -> Result<(Value, Vec<u8>), String> {
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    render_at(session, ItemId(comp), time, PREVIEW_MAX_SIDE)
}

fn render_at(
    session: &l8engine_engine::Session,
    comp: ItemId,
    time: f64,
    max_side: u32,
) -> Result<(Value, Vec<u8>), String> {
    if !time.is_finite() || time < 0.0 {
        return Err("Ungültige Vorschauzeit".into());
    }
    let tick = Tick::from_seconds_f64(time);
    let (width, height, rgba) = session
        .render_rgba8(comp, tick, max_side)
        .map_err(|error| error.to_string())?;
    let mut packet = Vec::with_capacity(PIXEL_HEADER_BYTES + rgba.len());
    for field in [PIXEL_MAGIC, width, height] {
        packet.extend_from_slice(&field.to_le_bytes());
    }
    packet.extend_from_slice(&rgba);
    Ok((
        json!({"format":"rgba","width":width,"height":height,"time":tick.seconds()}),
        packet,
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reuses_only_confirmed_identical_pixels_and_discards_closed_project_data() {
        let mut cache = FrameCache::default();
        let (first, pixels) = cache.prepare(json!({}), vec![1, 2, 3, 255], None);
        assert!(pixels.is_some());
        let revision = first["revision"].as_u64();
        let (same, pixels) = cache.prepare(json!({}), vec![1, 2, 3, 255], revision);
        assert_eq!(same["reused"], true);
        assert!(pixels.is_none());
        let (_, pixels) = cache.prepare(json!({}), vec![1, 2, 3, 255], None);
        assert!(pixels.is_some());
        let (changed, pixels) = cache.prepare(json!({}), vec![1, 2, 4, 255], revision);
        assert!(pixels.is_some());
        assert_ne!(changed["revision"], first["revision"]);
        let latest = changed["revision"].as_u64();
        cache.clear();
        let (reopened, pixels) = cache.prepare(json!({}), vec![1, 2, 4, 255], latest);
        assert!(pixels.is_some());
        assert_ne!(reopened["revision"], changed["revision"]);
    }

    #[test]
    fn pixels_match_png_and_preserve_project_and_undo_state() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend.exec("file.openDemoProject", json!({})).unwrap();
        let before = backend.exec("project.summary", json!({})).unwrap();
        let undo = backend.session().unwrap().history.undo.len();
        for time in [0.0, 0.4, 4.8] {
            let (metadata, packet) = render(&mut backend, time).unwrap();
            let reference = backend.render(None, Some(time), PREVIEW_MAX_SIDE).unwrap();
            let decoded = image::RgbaImage::from_raw(
                reference.width,
                reference.height,
                packet[PIXEL_HEADER_BYTES..].to_vec(),
            )
            .unwrap();
            assert_eq!(
                decoded,
                image::load_from_memory(&reference.png).unwrap().to_rgba8()
            );
            assert_eq!(metadata["width"], reference.width);
            assert_eq!(metadata["height"], reference.height);
        }
        assert_eq!(backend.exec("project.summary", json!({})).unwrap(), before);
        assert_eq!(backend.session().unwrap().history.undo.len(), undo);
    }
}
