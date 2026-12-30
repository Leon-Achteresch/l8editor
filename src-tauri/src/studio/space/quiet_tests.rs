use super::*;

fn picture(shade: impl Fn(u32, u32) -> f32) -> Arc<Image> {
    let mut image = Image::new(320, 180);
    for y in 0..180 {
        for x in 0..320 {
            let value = shade(x, y);
            image.set(x, y, [value, value, value, 1.0]);
        }
    }
    Arc::new(image)
}

fn checker(x: u32, y: u32) -> f32 {
    ((x / 3 + y / 3) % 2) as f32
}

#[test]
fn the_flat_part_of_a_busy_picture_is_found_with_its_text_color() {
    let busy = picture(|x, y| if x < 160 { 0.05 } else { checker(x, y) });
    let found = areas(&[busy], [1920.0, 1080.0], &[]);
    let best = &found[0];
    assert!(best.bounds[2] <= 970.0 && best.bounds[2] >= 900.0 && best.bounds[0] <= 110.0, "{best:?}");
    assert!(best.bright_text && best.contrast > 15.0 && best.calm == "sehr ruhig", "{best:?}");
    let light = areas(&[picture(|_, _| 0.95)], [1920.0, 1080.0], &[]);
    assert!(!light[0].bright_text && light[0].contrast > 15.0, "{light:?}");
}

#[test]
fn objects_and_moving_parts_are_left_free() {
    let calm = picture(|_, _| 0.2);
    let taken = [0.0, 0.0, 1920.0, 560.0];
    let found = areas(std::slice::from_ref(&calm), [1920.0, 1080.0], &[taken]);
    assert!(found.iter().all(|quiet| quiet.bounds[1] >= 540.0), "{found:?}");
    let moved = picture(|x, _| if x > 200 { 0.9 } else { 0.2 });
    let found = areas(&[calm, moved], [1920.0, 1080.0], &[]);
    assert!(found.iter().all(|quiet| quiet.bounds[2] <= 1210.0) && !found.is_empty(), "{found:?}");
}

#[test]
fn a_busy_picture_has_no_free_area() {
    assert!(areas(&[picture(checker)], [1920.0, 1080.0], &[]).is_empty());
    assert!(areas(&[], [1920.0, 1080.0], &[]).is_empty());
}
