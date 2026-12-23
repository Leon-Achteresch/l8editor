use crate::Px;

pub(crate) const BLOCK: usize = 16;

const WHOLE_NUMBERS: f64 = 4_503_599_627_370_496.0;

pub(crate) struct Ray {
    pub(crate) start: [f64; 2],
    pub(crate) step: [f64; 2],
}

impl Ray {
    #[inline(always)]
    pub(crate) fn at(&self, i: usize) -> [f64; 2] {
        [0, 1].map(|axis| self.start[axis] + self.step[axis] * i as f64 - 0.5)
    }

    #[inline(always)]
    pub(crate) fn sample(&self, data: &[Px], w: usize, first: usize, out: &mut [Px]) {
        let mut cells = [[0u32; BLOCK]; 2];
        let mut parts = [[0.0f32; BLOCK]; 2];
        for axis in 0..2 {
            let (start, step) = (self.start[axis], self.step[axis]);
            for (k, (cell, part)) in cells[axis].iter_mut().zip(&mut parts[axis]).enumerate() {
                let position = start + step * f64::from(first as i32 + k as i32) - 0.5;
                let nearest = (position + WHOLE_NUMBERS) - WHOLE_NUMBERS;
                let whole = nearest - if nearest > position { 1.0 } else { 0.0 };
                *cell = (whole + WHOLE_NUMBERS).to_bits() as u32;
                *part = (position - whole) as f32;
            }
        }
        for (k, o) in out.iter_mut().enumerate() {
            let i = cells[1][k] as usize * w + cells[0][k] as usize;
            let (top, bottom) = (&data[i..i + 2], &data[i + w..i + w + 2]);
            let (tx, ty) = (parts[0][k], parts[1][k]);
            *o = lerp(lerp(top[0], top[1], tx), lerp(bottom[0], bottom[1], tx), ty);
        }
    }
}

#[inline(always)]
fn lerp(a: Px, b: Px, t: f32) -> Px {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Image, hash_noise};

    #[test]
    fn matches_the_checked_sample_bit_for_bit() {
        let mut img = Image::new(4000, 5);
        for (i, p) in img.data.iter_mut().enumerate() {
            *p = [0, 1, 2, 3].map(|c| hash_noise(i as u32, c, 5));
        }
        for (start, step) in [([0.75, 1.0], [0.999, 0.0008]), ([3999.0, 4.25], [-0.9973, -0.0008]), ([7.5, 2.5], [1.0, 0.0]), ([0.5, 0.5], [0.5, 0.00099])] {
            let ray = Ray { start, step };
            for first in (0..3904).step_by(BLOCK) {
                let mut out = [[0.0; 4]; BLOCK];
                ray.sample(&img.data, 4000, first, &mut out);
                for (k, s) in out.iter().enumerate() {
                    let i = (first + k) as f64;
                    let want = img.sample_bilinear(start[0] + step[0] * i, start[1] + step[1] * i);
                    assert_eq!(s.map(f32::to_bits), want.map(f32::to_bits), "{start:?} + {step:?} * {i}");
                }
            }
        }
    }
}
