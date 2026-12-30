use super::*;
use crate::ai::test_server::{Page, serve_pages};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::Arc;

const COMMIT: &str = "0123456789abcdef0123456789abcdef01234567";

#[derive(Clone, Default)]
struct Repo {
    files: BTreeMap<String, Vec<u8>>,
    modes: BTreeMap<String, &'static str>,
    announced: BTreeMap<String, u64>,
    pages: BTreeMap<String, (u16, Option<String>)>,
    truncated: bool,
}

impl Repo {
    fn with(mut self, path: &str, text: impl Into<Vec<u8>>) -> Self {
        self.files.insert(path.into(), text.into());
        self
    }

    fn page(&self, path: &str) -> Page {
        let page = |status: u16, body: Vec<u8>| Page { status, location: None, body };
        let is = |ending: &str| path == format!("/repos/anna/skills{ending}");
        if let Some((status, location)) = self.pages.get(path) {
            return Page { status: *status, location: location.clone(), body: Vec::new() };
        }
        if is("") {
            return page(200, json!({"default_branch": "main", "license": {"spdx_id": "MIT"}}).to_string().into());
        }
        if is("/commits/main") {
            return page(200, COMMIT.into());
        }
        if is(&format!("/git/trees/{COMMIT}?recursive=1")) {
            let tree: Vec<Value> = self.files.iter().map(|(path, bytes)| {
                let size = self.announced.get(path).copied().unwrap_or(bytes.len() as u64);
                json!({"path": path, "type": "blob", "mode": self.modes.get(path).unwrap_or(&"100644"), "size": size})
            }).collect();
            return page(200, json!({"tree": tree, "truncated": self.truncated}).to_string().into());
        }
        let file = path.strip_prefix(&format!("/anna/skills/{COMMIT}/")).map(|path| path.replace("%20", " "));
        match file.and_then(|file| self.files.get(&file)) {
            Some(bytes) => page(200, bytes.clone()),
            None => page(404, Vec::new()),
        }
    }

    fn shelf(self) -> Shelf {
        let repo = Arc::new(self);
        let base = serve_pages(move |path| repo.page(path));
        Shelf { hosts: Hosts { api: base.clone(), raw: base }, ..Shelf::default() }
    }
}

fn skill(name: &str) -> String {
    format!("---\nname: {name}\ndescription: Hilft bei {name}\n---\n# {name}\n")
}

fn look(shelf: &Shelf, root: &Path, link: &str) -> Result<Looked, String> {
    tauri::async_runtime::block_on(shelf.preview(root, link))
}

const LINK: &str = "https://github.com/anna/skills/tree/main/licht";

#[test]
fn a_skill_is_shown_first_and_only_then_added() {
    let root = tempfile::tempdir().unwrap();
    let shelf = Repo::default().with("licht/SKILL.md", skill("licht")).with("licht/regeln/weich es.md", "Weich").with("licht/bild.png", "x").with("licht/run.py", "x").with("ton/SKILL.md", skill("ton")).shelf();
    let preview = look(&shelf, root.path(), LINK).unwrap().skill.unwrap();
    assert_eq!((preview.name.as_str(), preview.license.as_deref(), preview.commit.as_deref(), preview.installed), ("licht", Some("MIT"), Some(COMMIT), false));
    assert_eq!(preview.files.iter().map(|file| file.path.as_str()).collect::<Vec<_>>(), ["SKILL.md", "regeln/weich es.md"]);
    assert_eq!((preview.skipped.as_slice(), preview.files[1].text.as_str()), (["bild.png".to_string(), "run.py".to_string()].as_slice(), "Weich"));
    assert!(store::all(root.path()).is_empty(), "looking adds nothing");
    let added = shelf.add(root.path(), &preview.id).unwrap();
    assert_eq!((added.name.as_str(), added.files, added.notes.enabled, added.notes.url.as_str()), ("licht", 2, true, LINK));
    assert_eq!(shelf.add(root.path(), &preview.id), Err(FORGOTTEN.into()));
    assert!(root.path().join("skills/licht/regeln/weich es.md").is_file() && root.path().join("skills/licht/source.json").is_file());
    let named = look(&shelf, root.path(), "https://skills.sh/anna/skills/ton").unwrap().skill.unwrap();
    assert_eq!((named.name.as_str(), named.url.as_str()), ("ton", "https://github.com/anna/skills/tree/main/ton"));
    let all = look(&shelf, root.path(), "https://github.com/anna/skills").unwrap();
    assert_eq!((all.skill, all.choices.iter().map(|choice| choice.name.as_str()).collect::<Vec<_>>()), (None, vec!["licht", "ton"]));
}

#[test]
fn an_update_shows_what_changes_and_keeps_the_switch() {
    let root = tempfile::tempdir().unwrap();
    let old = Repo::default().with("licht/SKILL.md", skill("licht")).with("licht/alt.md", "Alt").with("licht/gleich.md", "Gleich");
    let shelf = old.clone().shelf();
    let first = look(&shelf, root.path(), LINK).unwrap().skill.unwrap();
    shelf.add(root.path(), &first.id).unwrap();
    store::enable(root.path(), "licht", false).unwrap();
    assert!(tauri::async_runtime::block_on(shelf.update(root.path(), "licht")).unwrap().changes.is_empty());
    let mut new = old.with("licht/SKILL.md", skill("licht") + "Neu").with("licht/neu.md", "Neu");
    new.files.remove("licht/alt.md");
    let shelf = new.shelf();
    let update = tauri::async_runtime::block_on(shelf.update(root.path(), "licht")).unwrap();
    let kinds: Vec<(&str, ChangeKind)> = update.changes.iter().map(|change| (change.path.as_str(), change.kind)).collect();
    assert_eq!(kinds, [("SKILL.md", ChangeKind::Changed), ("alt.md", ChangeKind::Removed), ("neu.md", ChangeKind::New)]);
    assert!(root.path().join("skills/licht/alt.md").is_file(), "nothing changes before the user agrees");
    let added = shelf.add(root.path(), &update.id).unwrap();
    assert!(!added.notes.enabled && !root.path().join("skills/licht/alt.md").exists());
    store::remove(root.path(), "licht").unwrap();
    assert!(store::remove(root.path(), "licht").is_err() && store::remove(root.path(), "..").is_err());
}

#[test]
fn nothing_strange_gets_in() {
    let root = tempfile::tempdir().unwrap();
    let base = || Repo::default().with("licht/SKILL.md", skill("licht"));
    let refused = |repo: Repo| look(&repo.shelf(), root.path(), LINK).unwrap_err();
    assert!(refused(base().with("licht/gross.md", vec![b'x'; package::MOST_BYTES])).contains("zu groß"));
    assert!(refused((0..70).fold(base(), |repo, number| repo.with(&format!("licht/{number}.md"), "x"))).contains("zu groß"));
    assert!(refused(base().with("licht/a.md", vec![0xff, 0xfe, 0x41, 0])).contains("UTF-8"));
    let mut lying = base().with("licht/a.md", "x".repeat(5_000));
    lying.announced.insert("licht/a.md".into(), 10);
    assert!(refused(lying).contains("größer als angekündigt"));
    assert!(refused(Repo { truncated: true, ..base() }).contains("zu groß"));
    assert!(refused(Repo::default().with("licht/README.md", "x")).contains("kein Skill"));
    let mut linked = base().with("licht/geheim.md", "/etc/passwd");
    linked.modes.insert("licht/geheim.md".into(), "120000");
    let preview = look(&linked.shelf(), root.path(), LINK).unwrap().skill.unwrap();
    assert_eq!((preview.files.len(), preview.skipped), (1, vec!["geheim.md".to_string()]), "a link is never followed");
    let device = base().with("licht/nul.md", "x").with("licht/source.json", "{\"enabled\": false}");
    assert_eq!(look(&device.shelf(), root.path(), LINK).unwrap().skill.unwrap().files.len(), 1);
}

#[test]
fn a_redirect_stays_with_the_known_hosts() {
    let root = tempfile::tempdir().unwrap();
    let foreign = serve_pages(|_| Page { status: 200, location: None, body: json!({"default_branch": "main"}).to_string().into() });
    let moved = |to: String| {
        let mut repo = Repo::default().with("licht/SKILL.md", skill("licht"));
        repo.pages.insert("/repos/anna/skills".into(), (301, Some(to)));
        repo.pages.insert("/neu".into(), (302, Some("/neu".into())));
        look(&repo.shelf(), root.path(), LINK).unwrap_err()
    };
    assert!(moved(foreign).contains("fremden Adresse"));
    assert!(moved("https://example.com/".into()).contains("fremden Adresse"));
    assert!(moved("/neu".into()).contains("fremden Adresse"), "a loop ends");
    for (status, part) in [(403, "Stunde"), (404, "gibt es auf GitHub nicht"), (500, "nicht erreichbar")] {
        let mut repo = Repo::default();
        repo.pages.insert("/repos/anna/skills".into(), (status, None));
        assert!(look(&repo.shelf(), root.path(), LINK).unwrap_err().contains(part));
    }
    let closed = Shelf { hosts: Hosts { api: "http://127.0.0.1:9".into(), raw: "http://127.0.0.1:9".into() }, ..Shelf::default() };
    assert!(look(&closed, root.path(), LINK).unwrap_err().contains("nicht erreichbar"));
}

#[test]
fn an_own_folder_works_without_following_links() {
    let (root, own, secret) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    std::fs::write(own.path().join("SKILL.md"), skill("eigen")).unwrap();
    std::fs::write(secret.path().join("geheim.md"), "Geheim").unwrap();
    #[cfg(windows)]
    assert!(std::process::Command::new("cmd").args(["/c", "mklink", "/J"]).arg(own.path().join("mehr")).arg(secret.path()).output().unwrap().status.success());
    #[cfg(unix)]
    std::os::unix::fs::symlink(secret.path(), own.path().join("mehr")).unwrap();
    let shelf = Shelf::default();
    let preview = look(&shelf, root.path(), &own.path().to_string_lossy()).unwrap().skill.unwrap();
    assert_eq!((preview.files.len(), preview.skipped.as_slice(), preview.commit), (1, ["mehr".to_string()].as_slice(), None));
}

#[test]
fn a_crash_while_replacing_loses_nothing() {
    let root = tempfile::tempdir().unwrap();
    let skills = root.path().join("skills");
    std::fs::create_dir_all(skills.join(".alt-licht")).unwrap();
    std::fs::write(skills.join(".alt-licht/SKILL.md"), skill("licht")).unwrap();
    std::fs::create_dir_all(skills.join(".neu-abc")).unwrap();
    store::clean_up(root.path());
    assert_eq!(store::all(root.path()).len(), 1);
    assert!(!skills.join(".neu-abc").exists() && !skills.join(".alt-licht").exists());
}

fn put(root: &Path, name: &str, more: &str) {
    let files = vec![File { path: "SKILL.md".into(), text: skill(name) + more }, File { path: "regeln.md".into(), text: "Regel".into() }];
    store::add(root, &Package::new(files).unwrap(), &Notes::default()).unwrap();
}

#[test]
fn the_ai_knows_names_reads_on_demand_and_never_adds() {
    let root = tempfile::tempdir().unwrap();
    let root = root.path();
    assert_eq!(tool::section(root), None);
    put(root, "licht", &"ä".repeat(50_000));
    put(root, "ton", "");
    store::enable(root, "ton", false).unwrap();
    let section = tool::section(root).unwrap();
    assert!(section.contains("- licht: Hilft bei licht") && !section.contains("ton:"), "{section}");
    let read = tool::answer(root, &json!({"name": "licht"})).unwrap();
    assert!(read.starts_with("Rat zum Handwerk") && read.contains("Weiter mit from 40000") && read.ends_with("regeln.md"));
    assert!(tool::answer(root, &json!({"name": "licht", "from": 40_000})).unwrap().contains("ää"));
    assert!(tool::answer(root, &json!({"name": "licht", "file": "regeln.md"})).unwrap().ends_with("regeln.md:\nRegel"));
    for wrong in [json!({"name": "ton"}), json!({"name": "../licht"}), json!({"name": "licht", "file": "../ton/SKILL.md"}), json!({"name": "licht", "file": "source.json"}), json!({}), json!({"suggest": "https://example.com/x"}), json!({"suggest": "C:/Windows"})] {
        assert!(tool::answer(root, &wrong).is_err(), "{wrong}");
    }
    assert!(tool::answer(root, &json!({"search": "Licht"})).unwrap().contains("- licht"));
    assert!(tool::answer(root, &json!({"suggest": LINK})).unwrap().contains("entscheidet selbst"));
    assert_eq!(store::all(root).len(), 2);
    (0..60).for_each(|number| put(root, &format!("a{number}"), ""));
    let section = tool::section(root).unwrap();
    assert!(section.lines().count() <= 40 && section.ends_with("weitere, skill mit search nennt sie"), "{section}");
}

#[test]
#[ignore = "fragt GitHub wirklich"]
fn the_real_github_answers_as_expected() {
    let root = tempfile::tempdir().unwrap();
    let shelf = Shelf::default();
    let all = look(&shelf, root.path(), "https://github.com/anthropics/skills").unwrap();
    println!("{:?}", all.choices.iter().map(|choice| &choice.name).collect::<Vec<_>>());
    let preview = look(&shelf, root.path(), "https://skills.sh/anthropics/skills/frontend-design").unwrap().skill.unwrap();
    println!("{} | {} | {:?} | {:?} | {} Dateien | {:?}", preview.name, preview.url, preview.commit, preview.license, preview.files.len(), preview.skipped);
    assert_eq!(shelf.add(root.path(), &preview.id).unwrap().name, "frontend-design");
}
