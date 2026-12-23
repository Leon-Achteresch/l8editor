use super::super::scene_tests::{RED, WHITE, canvas};
use super::*;

#[test]
fn the_grid_stays_close_to_a_square() {
    assert_eq!(columns(9, (320, 180)), 3);
    assert_eq!(columns(16, (320, 180)), 4);
    assert_eq!(columns(4, (320, 180)), 2);
    assert_eq!(columns(9, (180, 320)), 5);
    assert_eq!(columns(1, (320, 180)), 1);
}

#[test]
fn images_keep_their_order_and_the_gap_is_grey() {
    let sheet = compose(&[Arc::new(canvas(RED)), Arc::new(canvas(WHITE))], 160);
    let pixel = |x: u32, y: u32| &sheet.rgb[((y * sheet.width + x) * 3) as usize..][..3];
    assert_eq!((sheet.width, sheet.height), (160, 186));
    assert_eq!(pixel(80, 45), [230, 26, 26]);
    assert_eq!(pixel(80, 92), [128, 128, 128]);
    assert_eq!(pixel(80, 140), [255, 255, 255]);
}

#[test]
fn small_videos_are_not_enlarged() {
    let sheet = compose(&[Arc::new(l8engine_engine::raster::Image::filled(64, 36, RED))], 256);
    assert_eq!((sheet.width, sheet.height), (64, 36));
}
