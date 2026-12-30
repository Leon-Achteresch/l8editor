use super::*;

fn blank(plan: &Plan) -> Arc<Image> {
    Arc::new(Image::filled(plan.width as u32, plan.height as u32, [0.0, 0.0, 0.0, 1.0]))
}

fn pixel(canvas: &Canvas, x: usize, y: usize) -> Color {
    let at = (y * canvas.width + x) * 4;
    [canvas.rgba[at], canvas.rgba[at + 1], canvas.rgba[at + 2]]
}

#[test]
fn sheets_stay_small_for_every_shape_and_count() {
    for size in [(1920, 1080), (1080, 1920), (1080, 1080), (320, 180), (4000, 300), (1920, 16), (16, 1920)] {
        for count in 1..=6 {
            let plan = Plan::new(count, size);
            let cells: Vec<Cell> = (0..count).map(|index| Cell { time: Some(index as f64), ..Cell::default() }).collect();
            let canvas = draw(&plan, size, &vec![blank(&plan); count], &cells);
            assert!(canvas.width <= SHEET_SIDE && canvas.height <= SHEET_SIDE, "{size:?} {count}: {}×{}", canvas.width, canvas.height);
            assert!(plan.width.max(plan.height) >= 350, "{size:?} {count}: {plan:?}");
        }
    }
}

#[test]
fn boxes_are_drawn_where_they_were_measured() {
    let size = (1920, 1080);
    let plan = Plan::new(1, size);
    let mark = |number: usize, bounds: Bounds, fills: bool| Mark { number, outline: corners(bounds), fills };
    let cell = Cell { marks: vec![mark(1, [480.0, 270.0, 1440.0, 810.0], false), mark(2, [0.0, 0.0, 1920.0, 1080.0], true)], ..Cell::default() };
    let canvas = draw(&plan, size, &[blank(&plan)], &[cell]);
    let scale = plan.width as f64 / 1920.0;
    let at = |x: f64, y: f64| ((MARGIN.0 as f64 + x * scale).round() as usize, (MARGIN.1 as f64 + y * scale).round() as usize);
    let near = |(x, y): (usize, usize), color: Color| (x - 1..=x + 1).any(|x| (y - 1..=y + 1).any(|y| pixel(&canvas, x, y) == color));
    for spot in [at(1440.0, 600.0), at(900.0, 810.0), at(480.0, 700.0), at(1200.0, 270.0)] {
        assert!(near(spot, ink(1)), "{spot:?}");
    }
    assert!(near(at(20.0, 1060.0), ink(2)) && !near(at(1800.0, 1075.0), ink(2)));
}

#[test]
fn tags_do_not_hide_each_other() {
    let size = (1000, 1000);
    let plan = Plan::new(1, size);
    let mark = |number: usize| Mark { number, outline: corners([100.0, 100.0, 400.0, 400.0]), fills: false };
    let mut canvas = Canvas::new(1_280, 1_280, PAPER);
    let inside = Area { left: 54, top: 22, right: 54 + plan.width as i64, bottom: 22 + plan.height as i64 };
    let mut pen = Pen { canvas: &mut canvas, inside, size: (1000.0, 1000.0), scale: plan.width as f64 / 1000.0, tags: Vec::new() };
    pen.marks(&Cell { marks: (1..=12).map(mark).collect(), ..Cell::default() });
    assert_eq!(pen.tags.len(), 12);
    for (index, tag) in pen.tags.iter().enumerate() {
        assert!(pen.tags[index + 1..].iter().all(|other| !other.meets(tag)));
    }
}
