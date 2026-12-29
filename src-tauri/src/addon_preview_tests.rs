use super::*;
use l8engine_automation::Backend;
use std::sync::Mutex;

fn frames(backend: &mut Backend, params: Value) -> Result<(Preview, Vec<Vec<u8>>), String> {
    let preview = addons::preview(addons::scratch(backend.session().unwrap()), &params).map_err(|error| error.to_string())?;
    let packets = Mutex::new(vec![]);
    let finished = render(&preview, &|| true, &|packet| {
        packets.lock().unwrap().push(packet);
        Ok(())
    })?;
    assert!(finished);
    Ok((preview, packets.into_inner().unwrap()))
}

fn index_of(packet: &[u8]) -> u32 {
    u32::from_le_bytes(packet[packet.len() - 4..].try_into().unwrap())
}

#[test]
fn every_frame_arrives_once_and_the_poster_first() {
    let mut backend = Backend::headless(l8engine_host::session());
    let (preview, packets) = frames(&mut backend, json!({"id": "highlight", "values": {"text": "Hallo Welt"}})).unwrap();
    let mut indices: Vec<u32> = packets.iter().map(|packet| index_of(packet)).collect();
    assert_eq!(indices[0] as usize, order(preview.times.len())[0]);
    indices.sort_unstable();
    assert_eq!(indices, (0..u32::try_from(preview.times.len()).unwrap()).collect::<Vec<_>>());
    assert!(packets.iter().all(|packet| packet.len() == 16 + 270 * 480 * 4));
}

#[test]
fn the_preview_never_touches_the_project() {
    let mut backend = Backend::headless(l8engine_host::session());
    backend.exec("comp.new", json!({"width": 640, "height": 360, "duration": 4, "background": "#ff0000"})).unwrap();
    let before = backend.exec("project.summary", json!({})).unwrap();
    let (preview, packets) = frames(&mut backend, json!({"id": "comment"})).unwrap();
    assert_eq!(preview.size, [640, 360]);
    assert_eq!(&packets[0][12..16], &[255, 0, 0, 255]);
    assert_eq!(backend.exec("project.summary", json!({})).unwrap(), before);
}

#[test]
fn a_newer_request_stops_the_older_one() {
    let backend = &mut Backend::headless(l8engine_host::session());
    let preview = addons::preview(addons::scratch(backend.session().unwrap()), &json!({"id": "highlight"})).unwrap();
    let previews = AddonPreviews::default();
    let turn = previews.begin();
    let sent = AtomicUsize::new(0);
    let finished = render(&preview, &|| previews.current(turn), &|_| {
        sent.fetch_add(1, Ordering::Relaxed);
        previews.begin();
        Ok(())
    });
    assert_eq!(finished, Ok(false));
    assert_eq!(sent.load(Ordering::Relaxed), 1);
}

#[test]
fn missing_text_is_reported_instead_of_an_empty_picture() {
    let backend = &mut Backend::headless(l8engine_host::session());
    let error = frames(backend, json!({"id": "highlight", "values": {"text": "  "}})).err().unwrap();
    assert_eq!(error, "Es fehlt noch: Text.");
}
