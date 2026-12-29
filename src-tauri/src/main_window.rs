use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::Duration;
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, Manager};
use windows::Win32::Foundation::{LPARAM, WPARAM};
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::WindowsAndMessaging::{
    IDYES, MB_ICONERROR, MB_SETFOREGROUND, MB_YESNO, MSG, MessageBoxW, PM_REMOVE, PeekMessageW,
    PostThreadMessageW, WM_QUIT,
};
use windows::core::HSTRING;

const BROWSER_FOLDER_IN_USE: &str = "0x800700AA";
const BUSY_PAUSE: Duration = Duration::from_millis(250);
const BUSY_RETRIES: u32 = 120;
const FAILED_PAUSE: Duration = Duration::from_secs(1);
const FAILED_RETRIES: u32 = 3;
const FIRST_ATTEMPT: Duration = Duration::from_secs(15);
const FAILED_START: i32 = 1;
const FAILURE_TITLE: &str = "l8editor kann nicht starten";
const INSTALLER: &str = "https://go.microsoft.com/fwlink/p/?LinkId=2124703";

pub fn open(app: &App) {
    let record_crash = std::panic::take_hook();
    let problem = match tauri::webview_version() {
        Err(_) => missing(),
        Ok(version) => match create(app) {
            Ok(()) => return std::panic::set_hook(record_crash),
            Err(error) => broken(&version, &error.to_string()),
        },
    };
    eprintln!("{problem}");
    tauri_plugin_single_instance::destroy(app);
    if wants_download(&problem) {
        let _ = crate::desktop::open_in_browser(INSTALLER);
    }
    std::process::exit(FAILED_START);
}

fn create(app: &App) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .first()
        .ok_or(tauri::Error::WindowNotFound)?;
    let hidden = with_retries(std::thread::sleep, |busy, failed| {
        let builder = WebviewWindowBuilder::from_config(app.handle(), config)?.visible(busy == 0);
        within(FIRST_ATTEMPT * (failed + 1), || builder.build()).map(|_| busy > 0)
    })?;
    if hidden && let Some(window) = app.get_webview_window(&config.label) {
        window.show()?;
    }
    Ok(())
}

fn with_retries<T>(
    mut wait: impl FnMut(Duration),
    mut open: impl FnMut(u32, u32) -> tauri::Result<T>,
) -> tauri::Result<T> {
    let (mut busy, mut failed) = (0, 0);
    loop {
        let error = match open(busy, failed) {
            Err(error) => error,
            opened => return opened,
        };
        eprintln!("The window could not be opened: {error}");
        let (count, limit, pause) = if error.to_string().contains(BROWSER_FOLDER_IN_USE) {
            (&mut busy, BUSY_RETRIES, BUSY_PAUSE)
        } else {
            (&mut failed, FAILED_RETRIES, FAILED_PAUSE)
        };
        if *count == limit {
            return Err(error);
        }
        *count += 1;
        wait(pause);
    }
}

fn within<T>(limit: Duration, wait_for_browser: impl FnOnce() -> T) -> T {
    let waiting_thread = unsafe { GetCurrentThreadId() };
    let (answered, answer) = mpsc::channel::<()>();
    let watch = std::thread::spawn(move || {
        if answer.recv_timeout(limit) == Err(RecvTimeoutError::Timeout) {
            let _ = unsafe { PostThreadMessageW(waiting_thread, WM_QUIT, WPARAM(0), LPARAM(0)) };
        }
    });
    let outcome = wait_for_browser();
    drop(answered);
    let _ = watch.join();
    let _ = unsafe { PeekMessageW(&mut MSG::default(), None, WM_QUIT, WM_QUIT, PM_REMOVE) };
    outcome
}

fn missing() -> String {
    format!(
        "Auf diesem PC fehlt WebView2 von Microsoft. l8editor zeigt damit seine Fenster an. Es ist kostenlos.\n\n\
         So geht es weiter:\n\
         1. Auf „Ja“ klicken. Dein Browser lädt das Installationsprogramm von Microsoft.\n\
         2. Die Datei MicrosoftEdgeWebview2Setup.exe öffnen und warten, bis sie fertig ist.\n\
         3. l8editor neu starten.\n\n\
         {INSTALLER}\n\n\
         WebView2 jetzt laden?"
    )
}

fn broken(version: &str, error: &str) -> String {
    format!(
        "l8editor konnte sein Fenster nicht öffnen. Deine Projekte sind davon nicht betroffen.\n\n\
         Das hilft meistens, der Reihe nach:\n\
         1. l8editor noch einmal starten.\n\
         2. Den PC neu starten.\n\
         3. WebView2 von Microsoft reparieren: in den Windows-Einstellungen unter „Apps“ nach „WebView2“ suchen, dann „Ändern“ und „Reparieren“.\n\
         4. WebView2 neu laden und installieren, falls es veraltet ist.\n\n\
         {INSTALLER}\n\n\
         WebView2 jetzt laden?\n\n\
         Technische Angabe: WebView2 {version}, {error}"
    )
}

fn wants_download(problem: &str) -> bool {
    let (text, title) = (HSTRING::from(problem), HSTRING::from(FAILURE_TITLE));
    unsafe {
        MessageBoxW(
            None,
            &text,
            &title,
            MB_YESNO | MB_ICONERROR | MB_SETFOREGROUND,
        ) == IDYES
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::UI::WindowsAndMessaging::GetMessageW;

    const DISCONNECTED: &str = "WebView2 error: HRESULT(0x80010108)";
    const BUSY: &str = "WebView2 error: HRESULT(0x800700AA)";

    fn open_after(failures: &[&str]) -> (tauri::Result<(u32, u32)>, Vec<Duration>) {
        let mut pauses = Vec::new();
        let opened = with_retries(
            |pause| pauses.push(pause),
            |busy, failed| match failures.get((busy + failed) as usize) {
                Some(message) => Err(std::io::Error::other((*message).to_owned()).into()),
                None => Ok((busy, failed)),
            },
        );
        (opened, pauses)
    }

    #[test]
    fn opens_at_once_without_a_failure() {
        let (opened, pauses) = open_after(&[]);
        assert_eq!((opened.unwrap(), pauses.len()), ((0, 0), 0));
    }

    #[test]
    fn waits_until_the_previous_browser_has_let_go_of_the_folder() {
        let (opened, pauses) = open_after(&[BUSY; BUSY_RETRIES as usize]);
        assert_eq!(opened.unwrap(), (BUSY_RETRIES, 0));
        assert_eq!(pauses, [BUSY_PAUSE; BUSY_RETRIES as usize]);
        assert!(open_after(&[BUSY; BUSY_RETRIES as usize + 1]).0.is_err());
    }

    #[test]
    fn tries_three_more_times_when_the_browser_disconnects() {
        let (opened, pauses) = open_after(&[DISCONNECTED; 3]);
        assert_eq!(opened.unwrap(), (0, 3));
        assert_eq!(pauses, [FAILED_PAUSE; 3]);
        let (opened, pauses) = open_after(&[DISCONNECTED; 4]);
        assert!(opened.unwrap_err().to_string().contains("0x80010108"));
        assert_eq!(pauses.len(), 3);
    }

    #[test]
    fn a_busy_folder_after_a_disconnect_does_not_use_up_the_retries() {
        let (opened, _) = open_after(&[
            DISCONNECTED,
            BUSY,
            BUSY,
            BUSY,
            BUSY,
            DISCONNECTED,
            DISCONNECTED,
        ]);
        assert_eq!(opened.unwrap(), (4, 3));
    }

    #[test]
    fn a_browser_that_never_answers_ends_the_attempt_without_a_trace() {
        let answer = within(Duration::from_millis(50), || unsafe {
            GetMessageW(&mut MSG::default(), None, 0, 0)
        });
        assert_eq!(answer.0, 0);
        within(Duration::ZERO, || {
            std::thread::sleep(Duration::from_millis(50))
        });
        assert!(
            !unsafe { PeekMessageW(&mut MSG::default(), None, WM_QUIT, WM_QUIT, PM_REMOVE) }
                .as_bool()
        );
    }

    #[test]
    fn the_explanation_names_the_way_out_and_the_cause() {
        let text = broken("159.0.4402.78", DISCONNECTED);
        for part in ["Reparieren", INSTALLER, "159.0.4402.78", "0x80010108"] {
            assert!(text.contains(part), "{part}");
        }
        assert!(missing().contains(INSTALLER));
    }
}
