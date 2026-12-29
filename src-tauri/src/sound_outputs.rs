#[tauri::command]
pub async fn allow_sound_outputs(webview: tauri::Webview) -> bool {
    platform::allow(&webview).await
}

#[cfg(windows)]
mod platform {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, COREWEBVIEW2_PERMISSION_STATE_ALLOW, ICoreWebView2_13, ICoreWebView2Profile4,
    };
    use webview2_com::SetPermissionStateCompletedHandler;
    use windows::core::{HSTRING, Interface};

    pub async fn allow(webview: &tauri::Webview) -> bool {
        let Ok(url) = webview.url() else { return false };
        let origin = HSTRING::from(url.origin().ascii_serialization());
        let (sender, receiver) = tokio::sync::oneshot::channel();
        let asked = webview.with_webview(move |platform| {
            let done = SetPermissionStateCompletedHandler::create(Box::new(move |result| {
                let _ = sender.send(result.is_ok());
                Ok(())
            }));
            let changed = unsafe {
                (|| -> windows::core::Result<()> {
                    let page: ICoreWebView2_13 = platform.controller().CoreWebView2()?.cast()?;
                    let profile: ICoreWebView2Profile4 = page.Profile()?.cast()?;
                    profile.SetPermissionState(COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, &origin, COREWEBVIEW2_PERMISSION_STATE_ALLOW, &done)
                })()
            };
            if let Err(error) = changed {
                eprintln!("Ausgabegeräte lassen sich nicht auflisten: {error}");
            }
        });
        asked.is_ok() && receiver.await.unwrap_or(false)
    }
}

#[cfg(not(windows))]
mod platform {
    pub async fn allow(_webview: &tauri::Webview) -> bool {
        false
    }
}
