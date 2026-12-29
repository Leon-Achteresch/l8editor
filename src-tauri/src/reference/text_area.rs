const BLOCK_WIDTH: usize = 16;
const BLOCK_HEIGHT: usize = 4;
const STROKE_EDGE: f32 = 0.12;
const MIN_STROKES: usize = 3;
const MAX_STROKE: usize = 9;
const MIN_LINE_BLOCKS: usize = 2;
const MAX_LINE_BLOCKS_HIGH: usize = 14;

pub fn share(lumas: &[f32], width: usize, height: usize) -> f32 {
    let (columns, rows) = (width / BLOCK_WIDTH, height / BLOCK_HEIGHT);
    if columns == 0 || rows == 0 {
        return 0.0;
    }
    let striped: Vec<bool> = (0..columns * rows)
        .map(|block| {
            let (left, top) = (block % columns * BLOCK_WIDTH, block / columns * BLOCK_HEIGHT);
            let rows = (top..top + BLOCK_HEIGHT).filter(|y| strokes(&lumas[y * width + left..y * width + left + BLOCK_WIDTH]) >= MIN_STROKES);
            rows.count() * 2 >= BLOCK_HEIGHT
        })
        .collect();
    let mut covered = 0;
    for column in 0..columns {
        let mut start = 0;
        while start < rows {
            let run = (start..rows).take_while(|row| striped[row * columns + column]).count();
            if (1..=MAX_LINE_BLOCKS_HIGH).contains(&run) {
                covered += (start..start + run).filter(|row| has_neighbor(&striped[row * columns..(row + 1) * columns], column)).count();
            }
            start += run.max(1);
        }
    }
    covered as f32 / (columns * rows) as f32
}

fn has_neighbor(row: &[bool], column: usize) -> bool {
    let left = row[..column].iter().rev().take_while(|striped| **striped).count();
    let right = row[column..].iter().take_while(|striped| **striped).count();
    left + right >= MIN_LINE_BLOCKS
}

fn strokes(row: &[f32]) -> usize {
    let (mut turns, mut direction, mut last) = (0, 0i8, 0usize);
    for (index, pair) in row.windows(2).enumerate() {
        let step = pair[1] - pair[0];
        if step.abs() < STROKE_EDGE {
            continue;
        }
        let sign = if step > 0.0 { 1 } else { -1 };
        if sign != direction {
            if direction == 0 || index - last <= MAX_STROKE {
                turns += 1;
            }
            direction = sign;
        }
        last = index;
    }
    turns
}

#[cfg(test)]
#[path = "text_area_tests.rs"]
mod tests;
