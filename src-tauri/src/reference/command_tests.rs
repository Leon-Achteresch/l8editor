use super::super::clip_tests::{TestClip, sliding_square};
use super::super::footage::NO_VIDEO;
use super::*;

fn read(path: &Path) -> Result<Reference, String> {
    let cancel = Arc::new(AtomicBool::new(false));
    analyze(path, None, &Job::new(&cancel, &|_| {})).map(|entry| entry.reference)
}

fn written(name: &str, bytes: &[u8]) -> TestClip {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join(name);
    std::fs::write(&path, bytes).unwrap();
    TestClip { folder, path }
}

#[test]
fn a_portrait_video_becomes_a_profile_and_a_sheet() {
    let video = sliding_square(90, 160, 1.0, "h264");
    let reference = read(&video.path).unwrap();
    assert_eq!((reference.width, reference.height, reference.still), (90, 160, false));
    assert_eq!(reference.name, "Vorlage ü.mp4");
    assert!(reference.profile.contains("hochkant") && reference.profile.contains("nach rechts"), "{}", reference.profile);
    assert!(!reference.profile.contains("Vorlage ü"), "{}", reference.profile);
    let sheet = image::load_from_memory(&base64::decode(&reference.sheet.data).unwrap()).unwrap();
    assert_eq!((sheet.width(), sheet.height()), (reference.sheet.width, reference.sheet.height));
    assert!((2..=STYLE_IMAGES).contains(&reference.sheet.times.len()));
    assert!(reference.detailed_sheet.times.len() >= reference.sheet.times.len());
}

#[test]
fn a_single_image_is_a_still_reference() {
    let png = l8engine_automation::encode_png(64, 36, [30, 60, 200, 255].repeat(64 * 36), 0).unwrap();
    let file = written("bild.png", &png);
    let reference = read(&file.path).unwrap();
    assert!(reference.still && reference.sheet.times.len() == 1);
    assert!(reference.profile.contains("Standbild") && reference.profile.contains("#1E3CC8"), "{}", reference.profile);
}

#[test]
fn unreadable_files_name_the_problem() {
    let video = sliding_square(64, 36, 0.5, "h264");
    let bytes = std::fs::read(&video.path).unwrap();
    for file in [written("leer.mp4", &[]), written("text.mp4", b"kein Video"), written("halb.mp4", &bytes[..bytes.len() / 3])] {
        assert_eq!(read(&file.path).err().as_deref(), Some(NO_VIDEO), "{}", file.path.display());
    }
    assert_eq!(read(Path::new("fehlt.mp4")).err().as_deref(), Some(NO_VIDEO));
    assert_eq!(read(video.folder.path()).err().as_deref(), Some(NO_VIDEO));
}

#[test]
fn a_cached_video_is_not_read_again() {
    let video = sliding_square(64, 36, 0.5, "gif");
    let dir = tempfile::tempdir().unwrap();
    let cancel = Arc::new(AtomicBool::new(false));
    let progressed = AtomicBool::new(false);
    let progress = |_| progressed.store(true, Ordering::Relaxed);
    let first = cached(dir.path(), &video.path, None, &Job::new(&cancel, &progress)).unwrap();
    assert!(progressed.swap(false, Ordering::Relaxed));
    assert_eq!(cached(dir.path(), &video.path, None, &Job::new(&cancel, &progress)).unwrap(), first);
    let id = first.profile.rsplit_once(KEY_LABEL).unwrap().1;
    assert_eq!(cache::find(dir.path(), id).unwrap().reference, first);
    assert!(!progressed.load(Ordering::Relaxed));
}

#[test]
fn a_video_with_a_damaged_end_keeps_its_readable_start() {
    let video = sliding_square(320, 180, 4.0, "h264");
    let mut bytes = std::fs::read(&video.path).unwrap();
    let index = bytes.windows(4).rposition(|tag| tag == b"moov").unwrap();
    bytes[index * 6 / 10..index - 4].fill(0);
    let whole = read(&video.path).unwrap();
    let damaged = read(&written("beschaedigt.mp4", &bytes).path).unwrap();
    assert!(damaged.end <= whole.end && !damaged.sheet.times.is_empty());
    assert!(damaged.sheet.times.iter().all(|time| *time <= damaged.end), "{:?}", damaged.sheet.times);
}

#[test]
fn a_shortened_analysis_is_read_again_but_can_be_compared() {
    let video = sliding_square(64, 36, 2.0, "gif");
    let dir = tempfile::tempdir().unwrap();
    let cancel = Arc::new(AtomicBool::new(false));
    let hurried = Job { cancel: &cancel, progress: &|_| {}, budget: std::time::Duration::ZERO };
    let short = cached(dir.path(), &video.path, None, &hurried).unwrap();
    assert!(!cache::find(dir.path(), short.profile.rsplit_once(KEY_LABEL).unwrap().1).unwrap().complete);
    let full = cached(dir.path(), &video.path, None, &Job::new(&cancel, &|_| {})).unwrap();
    assert!(short.end < full.end, "{} {}", short.end, full.end);
}

#[test]
fn ranges_need_two_ordered_numbers() {
    assert_eq!(valid_range(None, None).unwrap(), None);
    assert!(valid_range(Some(1.0), Some(2.0)).unwrap().is_some());
    for (start, end) in [(Some(1.0), None), (Some(2.0), Some(1.0)), (Some(-1.0), Some(1.0)), (Some(0.0), Some(f64::NAN))] {
        assert!(valid_range(start, end).is_err());
    }
}
