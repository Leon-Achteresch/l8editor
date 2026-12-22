use tauri::Webview;

#[tauri::command]
pub fn l8engine_playback_priority(webview: Webview, active: bool) -> Result<(), String> {
    platform::set(&webview, active).map_err(|error| error.to_string())
}

#[cfg(windows)]
mod platform {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment8;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        ABOVE_NORMAL_PRIORITY_CLASS, GetCurrentProcessId, NORMAL_PRIORITY_CLASS, OpenProcess, PROCESS_SET_INFORMATION, SetPriorityClass,
    };
    use windows::core::Interface;

    pub fn set(webview: &tauri::Webview, active: bool) -> tauri::Result<()> {
        webview.with_webview(move |platform| {
            if let Err(error) = unsafe { apply(&platform.environment(), active) } {
                eprintln!("Vorrang für die Wiedergabe konnte nicht gesetzt werden: {error}");
            }
        })
    }

    unsafe fn apply(environment: &impl Interface, active: bool) -> windows::core::Result<()> {
        let class = if active { ABOVE_NORMAL_PRIORITY_CLASS } else { NORMAL_PRIORITY_CLASS };
        let environment: ICoreWebView2Environment8 = environment.cast()?;
        let mut ids = vec![unsafe { GetCurrentProcessId() }];
        unsafe {
            let processes = environment.GetProcessInfos()?;
            let mut count = 0;
            processes.Count(&mut count)?;
            for index in 0..count {
                let mut id = 0;
                processes.GetValueAtIndex(index)?.ProcessId(&mut id)?;
                ids.push(id as u32);
            }
            for id in ids {
                let process = OpenProcess(PROCESS_SET_INFORMATION, false, id)?;
                let outcome = SetPriorityClass(process, class);
                CloseHandle(process)?;
                outcome?;
            }
        }
        Ok(())
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn set(_webview: &tauri::Webview, _active: bool) -> tauri::Result<()> {
        Ok(())
    }
}
