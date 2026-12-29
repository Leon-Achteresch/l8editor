use tauri::Webview;

#[tauri::command]
pub fn l8engine_playback_priority(webview: Webview, active: bool) -> Result<(), String> {
    set(&webview, active)
}

pub fn set(webview: &Webview, active: bool) -> Result<(), String> {
    platform::set(webview, active).map_err(|error| error.to_string())
}

#[cfg(windows)]
mod platform {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment8;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        ABOVE_NORMAL_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS, OpenProcess, PROCESS_CREATION_FLAGS, PROCESS_SET_INFORMATION, SetPriorityClass,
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
        let mut ids = vec![];
        unsafe {
            let processes = environment.GetProcessInfos()?;
            let mut count = 0;
            processes.Count(&mut count)?;
            for index in 0..count {
                let mut id = 0;
                processes.GetValueAtIndex(index)?.ProcessId(&mut id)?;
                ids.push(id as u32);
            }
        }
        change_all(&ids, class);
        Ok(())
    }

    fn change_all(ids: &[u32], class: PROCESS_CREATION_FLAGS) {
        for &id in ids {
            if let Err(error) = change(id, class) {
                eprintln!("Vorrang für Prozess {id} konnte nicht gesetzt werden: {error}");
            }
        }
    }

    fn change(id: u32, class: PROCESS_CREATION_FLAGS) -> windows::core::Result<()> {
        unsafe {
            let process = OpenProcess(PROCESS_SET_INFORMATION, false, id)?;
            let outcome = SetPriorityClass(process, class);
            CloseHandle(process)?;
            outcome
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use std::os::windows::io::AsRawHandle;
        use std::process::{Command, Stdio};
        use windows::Win32::Foundation::HANDLE;
        use windows::Win32::System::Threading::{GetCurrentProcess, GetPriorityClass};

        #[test]
        fn a_finished_process_does_not_keep_the_others_from_changing() {
            let mut running = Command::new("cmd").args(["/D", "/C", "set /p wait="]).stdin(Stdio::piped()).stdout(Stdio::null()).spawn().unwrap();
            let own = unsafe { GetPriorityClass(GetCurrentProcess()) };
            let class = || unsafe { GetPriorityClass(HANDLE(running.as_raw_handle())) };
            change_all(&[0, running.id()], ABOVE_NORMAL_PRIORITY_CLASS);
            assert_eq!(class(), ABOVE_NORMAL_PRIORITY_CLASS.0);
            change_all(&[0, running.id()], NORMAL_PRIORITY_CLASS);
            assert_eq!(class(), NORMAL_PRIORITY_CLASS.0);
            assert_eq!(unsafe { GetPriorityClass(GetCurrentProcess()) }, own);
            drop(running.stdin.take());
            running.wait().unwrap();
        }
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn set(_webview: &tauri::Webview, _active: bool) -> tauri::Result<()> {
        Ok(())
    }
}
