//! Lightweight, read-only timeline scrubbing through the existing RGBA renderer.
use l8engine_automation::Backend;

pub fn render(backend: &mut Backend, comp: u64, time: f64) -> Result<Vec<u8>, String> {
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let active = session
        .active_comp_id()
        .filter(|id| id.0 == comp)
        .ok_or("Die Vorschau gehört zu einer anderen Komposition")?;
    let composition = session
        .project
        .comp(active)
        .ok_or("Keine aktive Komposition")?;
    if !time.is_finite() || time < 0.0 || time >= composition.duration.seconds() {
        return Err("Ungültige Vorschauzeit".into());
    }
    // Enter once, avoiding repeated global Rayon scheduling for small pixel passes.
    crate::preview_pool::run(|| {
        super::editor_pixels::render(backend, time).map(|(_, pixels)| pixels)
    })?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn scrub_pixels_match_reference_without_changing_time_selection_dirty_or_history() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend.exec("file.openDemoProject", json!({})).unwrap();
        let before = backend.exec("project.summary", json!({})).unwrap();
        let comp = backend.session().unwrap().active_comp_id().unwrap().0;
        let undo = backend.session().unwrap().history.undo.len();
        let mut images = vec![];
        for time in [0.0, 0.4, 4.8, 0.4] {
            let packet = render(&mut backend, comp, time).unwrap();
            let png = backend.render(None, Some(time), 960).unwrap();
            let expected = image::load_from_memory(&png.png).unwrap().to_rgba8();
            assert_eq!(&packet[12..], expected.as_raw());
            assert_eq!(
                u32::from_le_bytes(packet[4..8].try_into().unwrap()),
                png.width
            );
            assert_eq!(
                u32::from_le_bytes(packet[8..12].try_into().unwrap()),
                png.height
            );
            images.push(packet);
        }
        assert_ne!(images[0], images[1]);
        assert_eq!(images[1], images[3]);
        assert_eq!(backend.exec("project.summary", json!({})).unwrap(), before);
        assert_eq!(backend.session().unwrap().history.undo.len(), undo);
        assert!(render(&mut backend, comp + 999, 0.0).is_err());
        for time in [-1.0, f64::NAN, f64::INFINITY, 1000.0] {
            assert!(render(&mut backend, comp, time).is_err());
        }
    }
}
