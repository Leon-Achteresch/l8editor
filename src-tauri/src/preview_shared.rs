use std::sync::RwLock;
use tauri::Webview;

pub const MAX_BYTES: usize = 96 * 1024 * 1024;

const MAX_REQUEST_LENGTH: usize = 64;

trait Slots: Send + Sync {
    #[allow(clippy::mut_from_ref)]
    fn slice(&self, offset: usize, bytes: usize) -> Option<&mut [u8]>;
}

#[derive(Default)]
pub struct SharedFrames(RwLock<Option<Box<dyn Slots>>>);

impl SharedFrames {
    pub fn write(&self, offset: usize, bytes: usize, fill: impl FnOnce(&mut [u8]) -> Result<(), String>) -> Result<(), String> {
        let memory = self.0.read().map_err(|_| "Vorschauspeicher ist nicht verfügbar")?;
        let slot = memory
            .as_ref()
            .and_then(|memory| memory.slice(offset, bytes))
            .ok_or("Vorschauspeicher ist nicht geöffnet")?;
        fill(slot)
    }

    pub fn wait_for_writes(&self) -> Result<(), String> {
        self.0.write().map(drop).map_err(|_| "Vorschauspeicher ist nicht verfügbar".into())
    }

    fn replace(&self, memory: Option<Box<dyn Slots>>) -> Result<(), String> {
        *self.0.write().map_err(|_| "Vorschauspeicher ist nicht verfügbar")? = memory;
        Ok(())
    }
}

#[tauri::command]
pub async fn l8engine_preview_share(
    webview: Webview,
    shared: tauri::State<'_, std::sync::Arc<SharedFrames>>,
    bytes: usize,
    request: String,
) -> Result<bool, String> {
    if bytes == 0 || bytes > MAX_BYTES {
        return Err("Ungültige Größe des Vorschauspeichers".into());
    }
    let memory = platform::open(&webview, bytes, share_data(&request)?).await;
    let opened = memory.is_some();
    shared.replace(memory)?;
    Ok(opened)
}

fn share_data(request: &str) -> Result<String, String> {
    let valid = (1..=MAX_REQUEST_LENGTH).contains(&request.len()) && request.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-');
    if valid { Ok(serde_json::json!({ "preview": request }).to_string()) } else { Err("Ungültige Kennung des Vorschauspeichers".into()) }
}

#[cfg(windows)]
mod platform {
    use super::Slots;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY, ICoreWebView2_17, ICoreWebView2Environment12, ICoreWebView2SharedBuffer,
    };
    use windows::core::{HSTRING, Interface};

    pub struct Memory {
        buffer: Option<ICoreWebView2SharedBuffer>,
        address: *mut u8,
        bytes: usize,
        webview: tauri::Webview,
    }

    unsafe impl Send for Memory {}
    unsafe impl Sync for Memory {}

    struct Closing(ICoreWebView2SharedBuffer);

    unsafe impl Send for Closing {}

    impl Closing {
        fn close(self) {
            let _ = unsafe { self.0.Close() };
        }
    }

    impl Drop for Memory {
        fn drop(&mut self) {
            if let Some(closing) = self.buffer.take().map(Closing) {
                let _ = self.webview.with_webview(move |_| closing.close());
            }
        }
    }

    impl Slots for Memory {
        fn slice(&self, offset: usize, bytes: usize) -> Option<&mut [u8]> {
            let end = offset.checked_add(bytes)?;
            (end <= self.bytes).then(|| unsafe { std::slice::from_raw_parts_mut(self.address.add(offset), bytes) })
        }
    }

    pub async fn open(webview: &tauri::Webview, bytes: usize, data: String) -> Option<Box<dyn Slots>> {
        let (sender, receiver) = tokio::sync::oneshot::channel();
        let owner = webview.clone();
        webview
            .with_webview(move |platform| {
                let shared = unsafe {
                    (|| -> windows::core::Result<Memory> {
                        let environment: ICoreWebView2Environment12 = platform.environment().cast()?;
                        let page: ICoreWebView2_17 = platform.controller().CoreWebView2()?.cast()?;
                        let buffer = environment.CreateSharedBuffer(bytes as u64)?;
                        let mut address = std::ptr::null_mut();
                        buffer.Buffer(&mut address)?;
                        page.PostSharedBufferToScript(&buffer, COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY, &HSTRING::from(data))?;
                        Ok(Memory { buffer: Some(buffer), address, bytes, webview: owner })
                    })()
                };
                let _ = sender.send(shared.map_err(|error| eprintln!("Gemeinsamer Vorschauspeicher ist nicht verfügbar: {error}")).ok());
            })
            .ok()?;
        receiver.await.ok()?.map(|memory| Box::new(memory) as Box<dyn Slots>)
    }
}

#[cfg(not(windows))]
mod platform {
    pub async fn open(_webview: &tauri::Webview, _bytes: usize, _data: String) -> Option<Box<dyn super::Slots>> {
        None
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::time::Duration;

    struct TestMemory(*mut u8, usize);

    unsafe impl Send for TestMemory {}
    unsafe impl Sync for TestMemory {}

    impl Slots for TestMemory {
        fn slice(&self, offset: usize, bytes: usize) -> Option<&mut [u8]> {
            (offset.checked_add(bytes)? <= self.1).then(|| unsafe { std::slice::from_raw_parts_mut(self.0.add(offset), bytes) })
        }
    }

    impl Drop for TestMemory {
        fn drop(&mut self) {
            drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(self.0, self.1)) });
        }
    }

    pub fn shared(bytes: usize) -> SharedFrames {
        let memory = Box::into_raw(vec![0u8; bytes].into_boxed_slice());
        SharedFrames(RwLock::new(Some(Box::new(TestMemory(memory.cast(), bytes)))))
    }

    pub fn read(shared: &SharedFrames, offset: usize, bytes: usize) -> Vec<u8> {
        let mut out = vec![];
        shared
            .write(offset, bytes, |slot| {
                out.extend_from_slice(slot);
                Ok(())
            })
            .unwrap();
        out
    }

    #[test]
    fn waits_until_running_writes_are_done() {
        let shared = shared(4);
        let (started, running) = mpsc::channel();
        std::thread::scope(|scope| {
            scope.spawn(|| {
                shared.write(0, 4, |slot| {
                    started.send(()).unwrap();
                    std::thread::sleep(Duration::from_millis(50));
                    slot.fill(1);
                    Ok(())
                })
            });
            running.recv().unwrap();
            shared.wait_for_writes().unwrap();
            assert_eq!(read(&shared, 0, 4), [1; 4]);
        });
    }

    #[test]
    fn rejects_writes_outside_the_memory() {
        let shared = shared(4);
        assert!(shared.write(1, 4, |_| Ok(())).is_err());
        assert!(shared.write(usize::MAX, 4, |_| Ok(())).is_err());
        assert!(SharedFrames::default().write(0, 1, |_| Ok(())).is_err());
    }

    #[test]
    fn share_requests_only_carry_plain_identifiers() {
        assert_eq!(share_data("a1-B2").unwrap(), r#"{"preview":"a1-B2"}"#);
        assert!(share_data(&"a".repeat(MAX_REQUEST_LENGTH)).is_ok());
        for request in ["", "a\"b", "ä", "a b", "a_b", &"a".repeat(MAX_REQUEST_LENGTH + 1)] {
            assert!(share_data(request).is_err(), "{request}");
        }
    }
}
