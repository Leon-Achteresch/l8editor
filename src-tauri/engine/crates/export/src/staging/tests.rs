use super::*;

#[test]
fn a_number_is_added_to_the_name_and_never_to_the_folder() {
    let named = |path: &str, lead: Option<&str>| numbered(Path::new(path), lead, 2);
    assert_eq!(named("Client #1/clip.v3.mp4", None), Path::new("Client #1/clip.v3_2.mp4"));
    assert_eq!(named("out/clip_00012.png", Some("clip_")), Path::new("out/clip_2_00012.png"));
    assert_eq!(named("out/clip00012.png", Some("clip")), Path::new("out/clip_2_00012.png"));
    assert_eq!(named("out/00012.png", None), Path::new("out/00012_2.png"));
}

#[test]
fn a_new_name_is_only_taken_when_it_is_free_on_every_kind_of_volume() {
    let folder = std::env::temp_dir().join(format!("l8-move-new-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    for move_file in [move_new, move_onto_placeholder] {
        let (source, taken, free) = (folder.join("1"), folder.join("taken.gif"), folder.join("free.gif"));
        std::fs::write(&source, b"new").unwrap();
        std::fs::write(&taken, b"old").unwrap();
        assert_eq!(move_file(&source, &taken).unwrap_err().kind(), ErrorKind::AlreadyExists);
        assert_eq!((std::fs::read(&taken).unwrap(), std::fs::read(&source).unwrap()), (b"old".to_vec(), b"new".to_vec()));
        move_file(&source, &free).unwrap();
        assert_eq!((std::fs::read(&free).unwrap(), source.exists()), (b"new".to_vec(), false));
        std::fs::remove_file(&free).unwrap();
        assert_eq!(move_file(&source, &free).unwrap_err().kind(), ErrorKind::NotFound);
        assert!(!free.exists(), "no empty file is left behind");
    }
    std::fs::remove_dir_all(folder).unwrap();
}
