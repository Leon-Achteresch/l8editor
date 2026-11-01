//! Lossless preview packets; long ranges retain changed rows between keyframes.
pub const PACKET_MAGIC: u32 = 0x38505256;
pub const REFERENCE_MAGIC: u32 = 0x38505252;
const DELTA_MAGIC: u32 = 0x3850444c;
const MIN_DELTA_FRAMES: usize = 64;
const KEYFRAME_INTERVAL: usize = 32;

struct PreviousFrame {
    frame: u32,
    width: u32,
    height: u32,
    rgba: Vec<u8>,
}

pub struct PreviewEncoder {
    enabled: bool,
    encoded: usize,
    interval: usize,
    previous: Option<PreviousFrame>,
}

impl PreviewEncoder {
    pub fn new(frames: usize) -> Self {
        Self {
            enabled: frames >= MIN_DELTA_FRAMES,
            encoded: 0,
            interval: KEYFRAME_INTERVAL,
            previous: None,
        }
    }

    pub fn stored() -> Self {
        Self {
            enabled: true,
            encoded: 0,
            interval: crate::preview_store::BLOCK_FRAMES,
            previous: None,
        }
    }

    pub fn restart_block(&mut self) {
        self.encoded = 0;
        self.previous = None;
    }

    pub fn encode(&mut self, frame: u32, width: u32, height: u32, rgba: Vec<u8>) -> Vec<u8> {
        let delta = self
            .previous
            .as_ref()
            .filter(|p| {
                p.width == width
                    && p.height == height
                    && p.frame < frame
                    && !self.encoded.is_multiple_of(self.interval)
            })
            .and_then(|previous| {
                let spans = l8engine_raster::changed_rgba_rows(&previous.rgba, &rgba, width)?;
                if spans.is_empty() {
                    return Some(reference_packet(frame, previous.frame));
                }
                let bytes = 24 + spans.iter().map(|span| 8 + span.len()).sum::<usize>();
                if bytes >= 16 + rgba.len() {
                    return None;
                }
                let mut packet = Vec::with_capacity(bytes);
                for value in [
                    DELTA_MAGIC,
                    frame,
                    previous.frame,
                    width,
                    height,
                    spans.len() as u32,
                ] {
                    packet.extend_from_slice(&value.to_le_bytes());
                }
                for span in spans {
                    packet.extend_from_slice(&(span.start as u32).to_le_bytes());
                    packet.extend_from_slice(&(span.len() as u32).to_le_bytes());
                    packet.extend_from_slice(&rgba[span]);
                }
                Some(packet)
            });
        let packet = delta.unwrap_or_else(|| {
            let mut packet = Vec::with_capacity(16 + rgba.len());
            for value in [PACKET_MAGIC, frame, width, height] {
                packet.extend_from_slice(&value.to_le_bytes());
            }
            packet.extend_from_slice(&rgba);
            packet
        });
        self.encoded += 1;
        if self.enabled {
            self.previous = Some(PreviousFrame {
                frame,
                width,
                height,
                rgba,
            });
        }
        packet
    }
}

pub fn reference_packet(frame: u32, source: u32) -> Vec<u8> {
    [REFERENCE_MAGIC, frame, source, 0]
        .into_iter()
        .flat_map(u32::to_le_bytes)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn word(packet: &[u8], offset: usize) -> u32 {
        u32::from_le_bytes(packet[offset..offset + 4].try_into().unwrap())
    }

    #[test]
    fn delta_packets_restore_every_byte_and_bound_the_reference_chain() {
        let mut encoder = PreviewEncoder::new(100);
        let mut restored = vec![0; 64 * 36 * 4];
        let mut previous = 0;
        for frame in 0..70 {
            let mut expected = vec![0; restored.len()];
            expected[frame as usize * 4..frame as usize * 4 + 4]
                .copy_from_slice(&[51, 72, 93, 255]);
            let packet = encoder.encode(frame, 64, 36, expected.clone());
            if frame % KEYFRAME_INTERVAL as u32 == 0 {
                assert_eq!(word(&packet, 0), PACKET_MAGIC);
            }
            match word(&packet, 0) {
                PACKET_MAGIC => restored.copy_from_slice(&packet[16..]),
                DELTA_MAGIC => {
                    assert_eq!(word(&packet, 8), previous);
                    let mut cursor = 24;
                    for _ in 0..word(&packet, 20) {
                        let offset = word(&packet, cursor) as usize;
                        let length = word(&packet, cursor + 4) as usize;
                        cursor += 8;
                        restored[offset..offset + length]
                            .copy_from_slice(&packet[cursor..cursor + length]);
                        cursor += length;
                    }
                    assert_eq!(cursor, packet.len());
                    assert!(packet.len() < expected.len());
                }
                _ => panic!("expected pixels or changes"),
            }
            assert_eq!(restored, expected);
            previous = frame;
        }
    }

    #[test]
    fn identical_frames_share_pixels_and_dense_changes_fall_back_to_raw() {
        let mut encoder = PreviewEncoder::new(100);
        let pixels = vec![5; 16 * 16 * 4];
        encoder.encode(0, 16, 16, pixels.clone());
        assert_eq!(encoder.encode(1, 16, 16, pixels), reference_packet(1, 0));
        assert_eq!(
            word(&encoder.encode(2, 16, 16, vec![7; 16 * 16 * 4]), 0),
            PACKET_MAGIC
        );
        assert_eq!(
            word(&encoder.encode(3, 8, 8, vec![7; 8 * 8 * 4]), 0),
            PACKET_MAGIC
        );
        let mut short = PreviewEncoder::new(2);
        short.encode(0, 8, 8, vec![0; 256]);
        assert_eq!(word(&short.encode(1, 8, 8, vec![0; 256]), 0), PACKET_MAGIC);
    }
}
