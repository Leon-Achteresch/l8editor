use l8engine_keyframe::stored_path::leaves_this_computer;
use std::cell::Cell;
use std::collections::BTreeSet;
use std::io::{Error, Result};
use std::sync::RwLock;

static CHOSEN: RwLock<BTreeSet<String>> = RwLock::new(BTreeSet::new());

thread_local! {
    static CHOOSING: Cell<bool> = const { Cell::new(true) };
}

/// Runs an edit someone else asked for: whatever it names, nobody here chose that file.
pub fn without_choosing<R>(work: impl FnOnce() -> R) -> R {
    struct Restore(bool);
    impl Drop for Restore {
        fn drop(&mut self) {
            CHOOSING.set(self.0);
        }
    }
    let _restore = Restore(CHOOSING.replace(false));
    work()
}

pub fn choose(path: &str) -> bool {
    CHOOSING.get() && leaves_this_computer(path) && CHOSEN.write().is_ok_and(|mut chosen| chosen.insert(path.trim().to_string()))
}

pub fn is_followed(path: &str) -> bool {
    !leaves_this_computer(path) || CHOSEN.read().is_ok_and(|chosen| chosen.contains(path.trim()))
}

pub(crate) fn read(path: &str) -> Result<String> {
    if is_followed(path) { std::fs::read_to_string(path.trim()) } else { Err(Error::other("the file is on a network share nobody chose")) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_on_a_network_share_is_read_only_once_it_was_chosen() {
        for local in ["C:/luts/a.cube", "/luts/a.cube", "look.cube"] {
            assert!(is_followed(local), "{local}");
        }
        for share in [r"\\server\share\a.cube", "//server/share/a.cube", r" \\server\share\a.cube"] {
            assert!(!is_followed(share), "{share}");
            assert!(crate::load_lut(share).is_none());
        }
        assert!(!without_choosing(|| choose(r"\\server\share\chosen.cube")));
        assert!(std::panic::catch_unwind(|| without_choosing(|| panic!("an edit that breaks off"))).is_err());
        assert!(!is_followed(r"\\server\share\chosen.cube"));
        assert!(choose(r"\\server\share\chosen.cube "));
        assert!(!choose(r"\\server\share\chosen.cube") && !choose("C:/luts/a.cube"));
        assert!(is_followed(r"\\server\share\chosen.cube"));
        assert!(!is_followed(r"\\server\share\a.cube"));
    }
}
