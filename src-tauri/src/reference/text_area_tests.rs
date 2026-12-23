use super::*;

const WIDTH: usize = 320;
const HEIGHT: usize = 180;

fn paint(ink: impl Fn(usize, usize) -> bool) -> Vec<f32> {
    (0..WIDTH * HEIGHT).map(|index| if ink(index % WIDTH, index / WIDTH) { 0.1 } else { 0.9 }).collect()
}

#[test]
fn a_line_of_letters_counts_and_flat_shapes_do_not() {
    let letters = share(&paint(|x, y| (40..280).contains(&x) && (80..100).contains(&y) && x % 6 < 2), WIDTH, HEIGHT);
    assert!((0.05..0.15).contains(&letters), "{letters}");
    assert_eq!(share(&paint(|x, y| x > 100 && y > 50), WIDTH, HEIGHT), 0.0);
    assert_eq!(share(&paint(|_, _| false), WIDTH, HEIGHT), 0.0);
}

#[test]
fn tall_stripes_are_a_pattern_not_text() {
    assert_eq!(share(&paint(|x, _| x % 6 < 3), WIDTH, HEIGHT), 0.0);
}

#[test]
fn tiny_images_are_safe() {
    assert_eq!(share(&[0.0; 9], 3, 3), 0.0);
}
