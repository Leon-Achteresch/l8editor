//! Bounded temporary backing store; rendering never waits for a visible WebView.
use std::io::{Read, Seek, SeekFrom, Write};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{
    Manager,
    ipc::{Channel, Response},
};
use tempfile::NamedTempFile;

pub const BLOCK_FRAMES: usize = 8;
const STORE_MAGIC: u32 = 0x38505354;
const BATCH_MAGIC: u32 = 0x38504254;
const MAX_STORE_BYTES: u64 = 4 * 1024 * 1024 * 1024;
const MAX_PACKET_BYTES: usize = 1920 * 1080 * 4 + 16;

#[derive(Clone, Copy)]
struct Block {
    offset: u64,
    bytes: usize,
    frames: u32,
    sealed: bool,
}

struct Contents {
    file: Option<NamedTempFile>,
    blocks: Vec<Block>,
    bytes: u64,
    frames: usize,
}

pub struct PreviewStore {
    contents: Mutex<Contents>,
    budget: u64,
}

impl PreviewStore {
    fn new(budget: u64) -> Result<Self, String> {
        let prefix = format!("l8-preview-{}-", std::process::id());
        let file = tempfile::Builder::new()
            .prefix(&prefix)
            .tempfile()
            .map_err(|error| format!("Vorschauspeicher konnte nicht angelegt werden: {error}"))?;
        Ok(Self {
            contents: Mutex::new(Contents {
                file: Some(file),
                blocks: vec![],
                bytes: 0,
                frames: 0,
            }),
            budget,
        })
    }

    pub fn append(&self, packet: &[u8], last: bool) -> Result<Vec<u8>, String> {
        if !(16..=MAX_PACKET_BYTES).contains(&packet.len()) {
            return Err("Ungültiges gespeichertes Vorschaubild".into());
        }
        let mut contents = self
            .contents
            .lock()
            .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?;
        let bytes = packet.len() + 4;
        if contents.bytes + bytes as u64 > self.budget {
            return Err("Der Vorschaucache ist voll. Bitte den Vorschaubereich verkürzen.".into());
        }
        if contents.frames.is_multiple_of(BLOCK_FRAMES) {
            let offset = contents.bytes;
            contents.blocks.push(Block {
                offset,
                bytes: 0,
                frames: 0,
                sealed: false,
            });
        }
        let file = contents
            .file
            .as_mut()
            .ok_or("Vorschaucache ist nicht mehr verfügbar")?;
        file.write_all(&(packet.len() as u32).to_le_bytes())
            .and_then(|_| file.write_all(packet))
            .map_err(|error| {
                format!("Vorschauspeicher konnte nicht geschrieben werden: {error}")
            })?;
        let block_index = contents.frames / BLOCK_FRAMES;
        let block = &mut contents.blocks[block_index];
        block.frames += 1;
        block.bytes += bytes;
        block.sealed = block.frames as usize == BLOCK_FRAMES || last;
        let sealed = block.sealed;
        contents.bytes += bytes as u64;
        contents.frames += 1;
        let frame = u32::from_le_bytes(
            packet[4..8]
                .try_into()
                .map_err(|_| "Ungültiges Vorschaubild")?,
        );
        Ok([STORE_MAGIC, frame, block_index as u32, u32::from(sealed)]
            .into_iter()
            .flat_map(u32::to_le_bytes)
            .collect())
    }

    pub fn read(&self, index: u32) -> Result<Vec<u8>, String> {
        let (mut file, block) = {
            let contents = self
                .contents
                .lock()
                .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?;
            let block = contents
                .blocks
                .get(index as usize)
                .copied()
                .filter(|block| block.sealed)
                .ok_or("Vorschaublock wird noch gerendert")?;
            let file = contents
                .file
                .as_ref()
                .ok_or("Vorschaucache ist nicht mehr verfügbar")?
                .reopen()
                .map_err(|error| {
                    format!("Vorschauspeicher konnte nicht geöffnet werden: {error}")
                })?;
            (file, block)
        };
        // A reopened handle has its own cursor. Reading completed blocks does not
        // hold the writer lock or interfere with its append position.
        let mut bytes = vec![0; 8 + block.bytes];
        bytes[..4].copy_from_slice(&BATCH_MAGIC.to_le_bytes());
        bytes[4..8].copy_from_slice(&block.frames.to_le_bytes());
        file.seek(SeekFrom::Start(block.offset))
            .and_then(|_| file.read_exact(&mut bytes[8..]))
            .map_err(|error| format!("Vorschauspeicher konnte nicht gelesen werden: {error}"))?;
        Ok(bytes)
    }

    fn close(&self) -> Result<(), String> {
        let file = self
            .contents
            .lock()
            .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?
            .file
            .take();
        if let Some(file) = file {
            file.close().map_err(|error| {
                format!("Vorschauspeicher konnte nicht entfernt werden: {error}")
            })?;
        }
        Ok(())
    }
}

#[derive(Clone, Default)]
pub struct PreviewStores(Arc<Mutex<Option<(String, Arc<PreviewStore>)>>>);

impl PreviewStores {
    pub fn start(&self, id: &str, cancelled: &AtomicBool) -> Result<Arc<PreviewStore>, String> {
        let store = Arc::new(PreviewStore::new(MAX_STORE_BYTES)?);
        let mut current = self
            .0
            .lock()
            .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?;
        if cancelled.load(Ordering::Relaxed) {
            return Err("Vorschau abgebrochen".into());
        }
        if let Some((_, previous)) = current.as_ref() {
            previous.close()?;
        }
        *current = Some((id.into(), store.clone()));
        Ok(store)
    }

    fn get(&self, id: &str) -> Result<Arc<PreviewStore>, String> {
        self.0
            .lock()
            .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?
            .as_ref()
            .filter(|(active, _)| active == id)
            .map(|(_, store)| store.clone())
            .ok_or("Vorschaucache ist nicht mehr verfügbar".into())
    }

    pub fn release(&self, id: &str) -> Result<(), String> {
        let mut current = self
            .0
            .lock()
            .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?;
        if current.as_ref().is_some_and(|(active, _)| active == id) {
            if let Some((_, store)) = current.take() {
                store.close()?;
            }
        }
        Ok(())
    }

    fn clear(&self) -> Result<(), String> {
        if let Some((_, store)) = self
            .0
            .lock()
            .map_err(|_| "Vorschauspeicher ist nicht verfügbar")?
            .take()
        {
            store.close()?;
        }
        Ok(())
    }
}

pub fn cleanup_on_exit(app: &tauri::AppHandle, event: &tauri::RunEvent) {
    // Tauri exits the process directly; Drop alone cannot clean up managed state
    // or caches still held by an in-flight renderer.
    if matches!(event, tauri::RunEvent::Exit) {
        if let Err(error) = app.state::<PreviewStores>().clear() {
            eprintln!("Vorschaucache konnte beim Beenden nicht freigegeben werden: {error}");
        }
    }
}

#[tauri::command]
pub async fn l8engine_preview_read_block(
    stores: tauri::State<'_, PreviewStores>,
    id: String,
    block: u32,
    on_block: Channel<Response>,
) -> Result<(), String> {
    let store = stores.get(&id)?;
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = store.read(block)?;
        on_block
            .send(Response::new(bytes))
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| format!("Vorschaucache konnte nicht geladen werden: {error}"))?
}

pub async fn release_in_background(stores: PreviewStores, id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || stores.release(&id))
        .await
        .map_err(|error| format!("Vorschaucache konnte nicht freigegeben werden: {error}"))?
}

#[tauri::command]
pub async fn l8engine_preview_release(
    stores: tauri::State<'_, PreviewStores>,
    id: String,
) -> Result<(), String> {
    release_in_background(stores.inner().clone(), id).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn packet(frame: u32) -> Vec<u8> {
        [0x38505256, frame, 1, 1, frame]
            .into_iter()
            .flat_map(u32::to_le_bytes)
            .collect()
    }

    #[test]
    fn sealed_blocks_round_trip_and_reads_do_not_move_the_writer_cursor() {
        let store = PreviewStore::new(4096).unwrap();
        let mut expected = vec![];
        for frame in 0..18 {
            let packet = packet(frame);
            let notification = store.append(&packet, frame == 17).unwrap();
            assert_eq!(
                u32::from_le_bytes(notification[4..8].try_into().unwrap()),
                frame
            );
            expected.extend_from_slice(&(packet.len() as u32).to_le_bytes());
            expected.extend_from_slice(&packet);
            if frame == 6 {
                assert!(store.read(0).is_err());
            }
            if frame >= 7 {
                assert_eq!(&store.read(0).unwrap()[8..], &expected[..8 * 24]);
            }
        }
        let blocks: Vec<_> = (0..3).map(|index| store.read(index).unwrap()).collect();
        let actual: Vec<_> = blocks
            .iter()
            .flat_map(|block| block[8..].iter().copied())
            .collect();
        assert_eq!(actual, expected);
        assert_eq!(u32::from_le_bytes(blocks[2][4..8].try_into().unwrap()), 2);
    }

    #[test]
    fn bounds_disk_use_and_removes_the_temporary_file_on_release() {
        let store = PreviewStore::new(24).unwrap();
        let path = store
            .contents
            .lock()
            .unwrap()
            .file
            .as_ref()
            .unwrap()
            .path()
            .to_owned();
        store.append(&packet(0), true).unwrap();
        assert!(store.append(&packet(1), true).unwrap_err().contains("voll"));
        assert!(path.exists());
        drop(store);
        assert!(!path.exists());
    }

    #[test]
    fn cancelled_starts_and_late_releases_cannot_replace_the_new_cache() {
        let stores = PreviewStores::default();
        stores.start("current", &AtomicBool::new(false)).unwrap();
        assert!(stores.start("cancelled", &AtomicBool::new(true)).is_err());
        stores.release("old").unwrap();
        assert!(stores.get("current").is_ok());
        stores.release("current").unwrap();
        assert!(stores.get("current").is_err());
    }

    #[test]
    fn release_and_shutdown_remove_files_while_a_worker_still_holds_the_store() {
        for shutdown in [false, true] {
            let stores = PreviewStores::default();
            let worker = stores.start("current", &AtomicBool::new(false)).unwrap();
            worker.append(&packet(0), true).unwrap();
            let path = worker
                .contents
                .lock()
                .unwrap()
                .file
                .as_ref()
                .unwrap()
                .path()
                .to_owned();
            if shutdown {
                stores.clear().unwrap();
            } else {
                stores.release("current").unwrap();
            }
            assert!(!path.exists());
            assert!(worker.append(&packet(1), true).is_err());
            assert!(worker.read(0).is_err());
        }
    }
}
