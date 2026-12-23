use std::time::Duration;
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, Manager};

const BROWSER_FOLDER_IN_USE: &str = "0x800700AA";
const RETRY_PAUSE: Duration = Duration::from_millis(250);
const RETRIES: u32 = 120;

pub fn open(app: &App) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .first()
        .ok_or(tauri::Error::WindowNotFound)?;
    let retried = until_browser_is_free(RETRY_PAUSE, |attempt| {
        let builder = WebviewWindowBuilder::from_config(app.handle(), config)?;
        builder.visible(attempt == 0).build().map(|_| attempt > 0)
    })?;
    if retried && let Some(window) = app.get_webview_window(&config.label) {
        window.show()?;
    }
    Ok(())
}

fn until_browser_is_free<T>(
    pause: Duration,
    mut open: impl FnMut(u32) -> tauri::Result<T>,
) -> tauri::Result<T> {
    let mut attempt = 0;
    loop {
        match open(attempt) {
            Err(error)
                if attempt < RETRIES && error.to_string().contains(BROWSER_FOLDER_IN_USE) =>
            {
                attempt += 1;
                std::thread::sleep(pause);
            }
            outcome => return outcome,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn failure(message: &str) -> tauri::Error {
        std::io::Error::other(message.to_owned()).into()
    }

    #[test]
    fn waits_until_the_previous_browser_has_let_go_of_the_folder() {
        let opened = until_browser_is_free(Duration::ZERO, |attempt| {
            if attempt < 3 {
                Err(failure("WebView2 error: HRESULT(0x800700AA)"))
            } else {
                Ok(attempt)
            }
        });
        assert_eq!(opened.unwrap(), 3);
    }

    #[test]
    fn gives_up_at_once_on_another_error_and_after_the_last_retry() {
        let mut attempts = 0;
        let other = until_browser_is_free(Duration::ZERO, |_| -> tauri::Result<()> {
            attempts += 1;
            Err(failure("WebView2 error: HRESULT(0x80004005)"))
        });
        assert!(other.is_err());
        assert_eq!(attempts, 1);
        let mut attempts = 0;
        let busy = until_browser_is_free(Duration::ZERO, |_| -> tauri::Result<()> {
            attempts += 1;
            Err(failure("WebView2 error: HRESULT(0x800700AA)"))
        });
        assert!(busy.is_err());
        assert_eq!(attempts, RETRIES + 1);
    }
}
