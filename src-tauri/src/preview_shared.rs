use std::sync::RwLock;
use tauri::Webview;

pub const MAX_BYTES: usize = 96 * 1024 * 1024;

#[derive(Default)]
pub struct SharedFrames(RwLock<Option<platform::Memory>>);

impl SharedFrames {
    pub fn write(&self, offset: usize, bytes: usize, fill: impl FnOnce(&mut [u8]) -> Result<(), String>) -> Result<(), String> {
        let memory = self.0.read().map_err(|_| "Vorschauspeicher ist nicht verfügbar")?;
        let slot = memory
            .as_ref()
            .and_then(|memory| memory.slice(offset, bytes))
            .ok_or("Vorschauspeicher ist nicht geöffnet")?;
        fill(slot)
    }

    fn replace(&self, memory: Option<platform::Memory>) -> Result<(), String> {
        *self.0.write().map_err(|_| "Vorschauspeicher ist nicht verfügbar")? = memory;
        Ok(())
    }
}

#[tauri::command]
pub async fn l8engine_preview_share(
    webview: Webview,
    shared: tauri::State<'_, std::sync::Arc<SharedFrames>>,
    bytes: usize,
) -> Result<bool, String> {
    if bytes == 0 || bytes > MAX_BYTES {
        return Err("Ungültige Größe des Vorschauspeichers".into());
    }
    let memory = platform::open(&webview, bytes).await;
    let opened = memory.is_some();
    shared.replace(memory)?;
    Ok(opened)
}

#[cfg(windows)]
mod platform {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY, ICoreWebView2_17, ICoreWebView2Environment12, ICoreWebView2SharedBuffer,
    };
    use windows::core::{HSTRING, Interface};

    pub struct Memory {
        buffer: ICoreWebView2SharedBuffer,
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
            let closing = Closing(self.buffer.clone());
            let _ = self.webview.with_webview(move |_| closing.close());
        }
    }

    impl Memory {
        #[allow(clippy::mut_from_ref)]
        pub fn slice(&self, offset: usize, bytes: usize) -> Option<&mut [u8]> {
            let end = offset.checked_add(bytes)?;
            (end <= self.bytes).then(|| unsafe { std::slice::from_raw_parts_mut(self.address.add(offset), bytes) })
        }
    }

    pub async fn open(webview: &tauri::Webview, bytes: usize) -> Option<Memory> {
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
                        page.PostSharedBufferToScript(&buffer, COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_ONLY, &HSTRING::from("{\"preview\":true}"))?;
                        Ok(Memory { buffer, address, bytes, webview: owner })
                    })()
                };
                let _ = sender.send(shared.map_err(|error| eprintln!("Gemeinsamer Vorschauspeicher ist nicht verfügbar: {error}")).ok());
            })
            .ok()?;
        receiver.await.ok()?
    }
}

#[cfg(not(windows))]
mod platform {
    pub struct Memory;

    impl Memory {
        #[allow(clippy::mut_from_ref)]
        pub fn slice(&self, _offset: usize, _bytes: usize) -> Option<&mut [u8]> {
            None
        }
    }

    pub async fn open(_webview: &tauri::Webview, _bytes: usize) -> Option<Memory> {
        None
    }
}
