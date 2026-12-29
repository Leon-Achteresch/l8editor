const BLOCK: usize = 64;
const WORD: usize = 8;
const PLANES: usize = 3;
const ROW_SAME: u8 = 0;
const ROW_CODED: u8 = 1;

type Planes = [Vec<u8>; PLANES];

fn planes(width: usize) -> Planes {
    std::array::from_fn(|_| vec![0u8; width.next_multiple_of(BLOCK)])
}

fn split_row(row: &[u8], [green, red, blue]: &mut Planes) {
    for (((pixel, g), r), b) in row.as_chunks::<4>().0.iter().zip(green).zip(red).zip(blue) {
        *g = pixel[1];
        *r = pixel[0].wrapping_sub(pixel[1]);
        *b = pixel[2].wrapping_sub(pixel[1]);
    }
}

fn join_row([green, red, blue]: &Planes, row: &mut [u8]) {
    for (((pixel, &g), &r), &b) in row.as_chunks_mut::<4>().0.iter_mut().zip(green).zip(red).zip(blue) {
        *pixel = [r.wrapping_add(g), g, b.wrapping_add(g), 255];
    }
}

const fn lanes(bits: u32, lane: u32) -> u64 {
    let ones = if bits >= 64 { u64::MAX } else { (1 << bits) - 1 };
    let mut mask = 0;
    let mut shift = 0;
    while shift < 64 {
        mask |= ones << shift;
        shift += lane;
    }
    mask
}

fn gather(word: u64, bits: u32) -> u64 {
    let pairs = (word & lanes(8, 16)) | ((word & !lanes(8, 16)) >> (8 - bits));
    let quads = (pairs & lanes(16, 32)) | ((pairs & !lanes(16, 32)) >> (16 - 2 * bits));
    (quads & lanes(32, 64)) | ((quads & !lanes(32, 64)) >> (32 - 4 * bits))
}

fn scatter(packed: u64, bits: u32) -> u64 {
    let quads = (packed & lanes(4 * bits, 64)) | (((packed >> (4 * bits)) & lanes(4 * bits, 64)) << 32);
    let pairs = (quads & lanes(2 * bits, 32)) | (((quads >> (2 * bits)) & lanes(2 * bits, 32)) << 16);
    (pairs & lanes(bits, 16)) | (((pairs >> bits) & lanes(bits, 16)) << 8)
}

fn pack_block(current: &[u8; BLOCK], above: &[u8; BLOCK], out: &mut Vec<u8>) {
    let mut coded = [0u8; BLOCK];
    let mut used = 0;
    for ((z, &c), &a) in coded.iter_mut().zip(current).zip(above) {
        let delta = c.wrapping_sub(a);
        *z = (delta << 1) ^ (((delta as i8) >> 7) as u8);
        used |= *z;
    }
    let bits = 8 - used.leading_zeros();
    out.push(bits as u8);
    if bits == 0 {
        return;
    }
    for word in coded.as_chunks::<WORD>().0 {
        out.extend_from_slice(&gather(u64::from_le_bytes(*word), bits).to_le_bytes()[..bits as usize]);
    }
}

fn unpack_block(packed: &[u8], bits: usize, row: &mut [u8; BLOCK]) {
    for (packed, target) in packed.chunks_exact(bits).zip(row.as_chunks_mut::<WORD>().0) {
        let mut word = [0u8; WORD];
        word[..bits].copy_from_slice(packed);
        let coded = scatter(u64::from_le_bytes(word), bits as u32).to_le_bytes();
        for (t, z) in target.iter_mut().zip(coded) {
            *t = t.wrapping_add((z >> 1) ^ (z & 1).wrapping_neg());
        }
    }
}

pub fn pack_rgba(rgba: &[u8], width: u32) -> Vec<u8> {
    let width = width as usize;
    if width == 0 {
        return vec![];
    }
    let mut out = Vec::with_capacity(rgba.len() / 4);
    let mut current = planes(width);
    let mut above = planes(width);
    let mut previous: Option<&[u8]> = None;
    for row in rgba.chunks_exact(width * 4) {
        if previous == Some(row) {
            out.push(ROW_SAME);
            continue;
        }
        previous = Some(row);
        out.push(ROW_CODED);
        split_row(row, &mut current);
        for (plane, above) in current.iter().zip(&above) {
            for (block, above) in plane.as_chunks().0.iter().zip(above.as_chunks().0) {
                pack_block(block, above, &mut out);
            }
        }
        std::mem::swap(&mut current, &mut above);
    }
    out
}

pub fn unpack_rgba(mut packed: &[u8], width: u32, out: &mut [u8]) -> Option<()> {
    let row_bytes = (width as usize).checked_mul(4).filter(|&bytes| bytes > 0 && out.len().is_multiple_of(bytes))?;
    let mut state = planes(width as usize);
    let mut done = 0;
    while done < out.len() {
        let (&kind, rest) = packed.split_first()?;
        packed = rest;
        match kind {
            ROW_SAME if done > 0 => out.copy_within(done - row_bytes..done, done),
            ROW_CODED => {
                for plane in &mut state {
                    for block in plane.as_chunks_mut::<BLOCK>().0 {
                        let (&bits, rest) = packed.split_first()?;
                        packed = rest;
                        if bits == 0 {
                            continue;
                        }
                        let bits = usize::from(bits);
                        if bits > 8 {
                            return None;
                        }
                        let (coded, rest) = packed.split_at_checked(BLOCK / WORD * bits)?;
                        packed = rest;
                        unpack_block(coded, bits, block);
                    }
                }
                join_row(&state, &mut out[done..done + row_bytes]);
            }
            _ => return None,
        }
        done += row_bytes;
    }
    packed.is_empty().then_some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn noise(width: usize, height: usize, amplitude: u32) -> Vec<u8> {
        let mut seed = 7u32;
        (0..width * height)
            .flat_map(|index| {
                let shade = (index % width) as u32;
                let mut channel = || {
                    seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                    (shade + (seed >> 24) % amplitude) as u8
                };
                [channel(), channel(), channel(), 255]
            })
            .collect()
    }

    #[test]
    fn restores_every_opaque_pixel_for_all_widths_and_noise_levels() {
        for (width, height) in [(1, 1), (3, 5), (63, 4), (64, 4), (65, 7), (200, 31)] {
            for amplitude in [1, 2, 5, 17, 64, 255] {
                let image = noise(width, height, amplitude);
                let packed = pack_rgba(&image, width as u32);
                let mut restored = vec![0; image.len()];
                assert_eq!(unpack_rgba(&packed, width as u32, &mut restored), Some(()));
                assert_eq!(restored, image, "{width}x{height} amplitude {amplitude}");
            }
        }
    }

    #[test]
    fn flat_and_repeated_rows_shrink_to_almost_nothing() {
        let image = [20, 30, 40, 255].repeat(1920 * 1080);
        assert!(pack_rgba(&image, 1920).len() < 16 * 1024);
    }

    #[test]
    fn rejects_damaged_input_without_panicking() {
        let image = noise(70, 6, 40);
        let packed = pack_rgba(&image, 70);
        let mut out = vec![0; image.len()];
        assert_eq!(unpack_rgba(&packed[..packed.len() - 1], 70, &mut out), None);
        assert_eq!(unpack_rgba(&[&packed[..], &[0]].concat(), 70, &mut out), None);
        assert_eq!(unpack_rgba(&[9], 70, &mut out), None);
        assert_eq!(unpack_rgba(&[ROW_SAME], 70, &mut out), None);
        assert_eq!(unpack_rgba(&packed, 0, &mut out), None);
    }
}
