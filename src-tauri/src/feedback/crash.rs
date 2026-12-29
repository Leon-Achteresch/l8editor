use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const FILE: &str = "last-crash.txt";
const MAX_AGE: Duration = Duration::from_secs(24 * 60 * 60);
const MAX_CHARS: usize = 2_000;

pub fn install(folder: PathBuf) {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        previous(info);
        record(&folder, &describe(info));
    }));
}

fn describe(info: &std::panic::PanicHookInfo<'_>) -> String {
    let message = info.payload_as_str().unwrap_or("Unbekannter Absturz");
    let place = info.location().map(|location| format!(" ({}:{})", location.file(), location.line())).unwrap_or_default();
    format!("{message}{place}")
}

fn record(folder: &Path, text: &str) {
    let text: String = text.chars().take(MAX_CHARS).collect();
    let _ = crate::mcp::config::write_private(&folder.join(FILE), text.as_bytes());
}

pub fn recent(folder: &Path) -> Option<String> {
    let path = folder.join(FILE);
    let written = std::fs::metadata(&path).and_then(|file| file.modified()).ok()?;
    let age = SystemTime::now().duration_since(written).unwrap_or_default();
    if age > MAX_AGE {
        return None;
    }
    std::fs::read_to_string(path).ok().filter(|text| !text.trim().is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_crash_stays_readable_for_a_day() {
        let folder = tempfile::tempdir().unwrap();
        assert_eq!(recent(folder.path()), None);
        record(folder.path(), "index out of bounds (src/x.rs:7)");
        assert_eq!(recent(folder.path()).unwrap(), "index out of bounds (src/x.rs:7)");
        let file = std::fs::File::options().write(true).open(folder.path().join(FILE)).unwrap();
        file.set_modified(SystemTime::now() - MAX_AGE - Duration::from_secs(60)).unwrap();
        assert_eq!(recent(folder.path()), None);
    }

    #[test]
    fn long_messages_are_cut_between_characters() {
        let folder = tempfile::tempdir().unwrap();
        record(folder.path(), &"ä".repeat(MAX_CHARS + 50));
        assert_eq!(recent(folder.path()).unwrap().chars().count(), MAX_CHARS);
    }
}
