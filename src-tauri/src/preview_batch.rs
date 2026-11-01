//! Bound IPC message size while amortizing WebView fetch/callback overhead.
const MAGIC: u32 = 0x38504254;
const MAX_FRAMES: u32 = 16;
const MAX_BYTES: usize = 8 * 1024 * 1024;

pub struct PreviewBatch {
    bytes: Vec<u8>,
    frames: u32,
}

impl Default for PreviewBatch {
    fn default() -> Self {
        Self {
            bytes: [MAGIC.to_le_bytes(), 0u32.to_le_bytes()].concat(),
            frames: 0,
        }
    }
}

impl PreviewBatch {
    pub fn push(&mut self, packet: Vec<u8>) -> Option<Vec<u8>> {
        let ready = if self.frames == MAX_FRAMES || self.bytes.len() + 4 + packet.len() > MAX_BYTES
        {
            self.take()
        } else {
            None
        };
        self.bytes
            .extend_from_slice(&(packet.len() as u32).to_le_bytes());
        self.bytes.extend_from_slice(&packet);
        self.frames += 1;
        ready
    }

    pub fn take(&mut self) -> Option<Vec<u8>> {
        if self.frames == 0 {
            return None;
        }
        self.bytes[4..8].copy_from_slice(&self.frames.to_le_bytes());
        Some(std::mem::take(self).bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounds_messages_by_frame_count_and_bytes_without_losing_packets() {
        for size in [16, 960 * 540 * 4 + 16] {
            let mut batches = vec![];
            let mut batch = PreviewBatch::default();
            for _ in 0..30 {
                if let Some(bytes) = batch.push(vec![0; size]) {
                    batches.push(bytes);
                }
            }
            if let Some(bytes) = batch.take() {
                batches.push(bytes);
            }
            assert!(batch.take().is_none());
            let mut total = 0;
            for bytes in batches {
                let count = u32::from_le_bytes(bytes[4..8].try_into().unwrap());
                assert!(count <= MAX_FRAMES);
                assert!(bytes.len() <= MAX_BYTES);
                assert_eq!(bytes.len(), 8 + count as usize * (4 + size));
                total += count;
            }
            assert_eq!(total, 30);
        }
    }
}
