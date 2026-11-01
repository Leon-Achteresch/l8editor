//! Lossless row spans for retaining/transferring changes between RGBA8 frames.
use std::ops::Range;

/// Minimal changed pixel span of each row, in byte offsets into `next`.
/// Equal rows are omitted. Invalid or differently sized input returns `None`.
pub fn changed_rgba_rows(previous: &[u8], next: &[u8], width: u32) -> Option<Vec<Range<usize>>> {
    let row_bytes = (width as usize).checked_mul(4).filter(|&bytes| bytes > 0)?;
    if previous.len() != next.len() || !next.len().is_multiple_of(row_bytes) {
        return None;
    }
    let mut spans = vec![];
    for (y, (a, b)) in previous.chunks_exact(row_bytes).zip(next.chunks_exact(row_bytes)).enumerate() {
        if a == b {
            continue;
        }
        let a = a.as_chunks::<4>().0;
        let b = b.as_chunks::<4>().0;
        let first = a.iter().zip(b).position(|(a, b)| a != b)?;
        let last = a.iter().zip(b).rposition(|(a, b)| a != b)?;
        spans.push(y * row_bytes + first * 4..y * row_bytes + (last + 1) * 4);
    }
    Some(spans)
}

#[cfg(test)]
mod tests {
    use super::changed_rgba_rows;

    #[test]
    fn changed_rows_round_trip_edges_alpha_and_unchanged_gaps() {
        let previous = vec![21; 8 * 5 * 4];
        let mut next = previous.clone();
        for pixel in [0, 7, 10, 11, 22, 39] {
            next[pixel * 4 + 3] = pixel as u8;
        }
        let spans = changed_rgba_rows(&previous, &next, 8).unwrap();
        assert_eq!(spans, [0..32, 40..48, 88..92, 156..160]);
        let mut restored = previous.clone();
        for span in spans {
            restored[span.clone()].copy_from_slice(&next[span]);
        }
        assert_eq!(restored, next);
        assert!(changed_rgba_rows(&next, &next, 8).unwrap().is_empty());
    }

    #[test]
    fn rejects_partial_rows_and_mismatched_frames() {
        assert!(changed_rgba_rows(&[0; 4], &[0; 4], 0).is_none());
        assert!(changed_rgba_rows(&[0; 4], &[0; 3], 1).is_none());
        assert!(changed_rgba_rows(&[0; 12], &[0; 12], 2).is_none());
    }
}
