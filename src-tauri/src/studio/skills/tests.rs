use super::*;
use crate::ai::agent::ToolHost;
use crate::studio::consent::{self, Consents, Topic};
use crate::studio::host::StudioHost;
use crate::studio::lab::Lab;
use crate::ai::test_server::{Page, serve_pages};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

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
        if is(&format!("/git/trees/{COMMIT}")) {
            let folders: std::collections::BTreeSet<&str> = self.files.keys().filter_map(|path| path.split_once('/')).map(|(folder, _)| folder).collect();
            let tree: Vec<Value> = folders.into_iter().map(|folder| json!({"path": folder, "type": "tree", "mode": "040000", "sha": format!("ordner-{folder}")})).collect();
            return page(200, json!({"tree": tree, "truncated": false}).to_string().into());
        }
        let below = path.strip_prefix("/repos/anna/skills/git/trees/ordner-").and_then(|path| path.strip_suffix("?recursive=1"));
        let start = below.map(|folder| format!("{folder}/")).unwrap_or_default();
        if below.is_some() || is(&format!("/git/trees/{COMMIT}?recursive=1")) {
            let tree: Vec<Value> = self.files.iter().filter_map(|(path, bytes)| Some((path, path.strip_prefix(&start)?, bytes))).map(|(whole, path, bytes)| {
                let size = self.announced.get(whole).copied().unwrap_or(bytes.len() as u64);
                json!({"path": path, "sha": format!("{:x}", bytes.iter().fold(7_u64, |sum, byte| sum.wrapping_mul(31).wrapping_add(u64::from(*byte)))), "type": "blob", "mode": self.modes.get(whole).unwrap_or(&"100644"), "size": size})
            }).collect();
            return page(200, json!({"tree": tree, "truncated": self.truncated && below.is_none()}).to_string().into());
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
        Shelf { github: GitHub::at(&base, &base), ..Shelf::default() }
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
    let huge = Repo { truncated: true, ..base() }.shelf();
    assert!(look(&huge, root.path(), "https://github.com/anna/skills").unwrap_err().contains("zum Ordner des Skills"));
    assert_eq!(look(&huge, root.path(), LINK).unwrap().skill.unwrap().files.len(), 1, "a folder of a huge repository still opens");
    assert!(look(&huge, root.path(), "https://github.com/anna/skills").is_err(), "a part never passes for the whole");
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
    let closed = Shelf { github: GitHub::at("http://127.0.0.1:9", "http://127.0.0.1:9"), ..Shelf::default() };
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

fn counted(repo: Repo) -> (Shelf, Arc<AtomicUsize>) {
    let asked = Arc::new(AtomicUsize::new(0));
    let seen = asked.clone();
    let base = serve_pages(move |path| {
        seen.fetch_add(usize::from(path.starts_with("/repos/")), Ordering::SeqCst);
        repo.page(path)
    });
    (Shelf { github: GitHub::at(&base, &base), ..Shelf::default() }, asked)
}

#[test]
fn a_collection_lists_its_skills_to_pick_from() {
    let root = tempfile::tempdir().unwrap();
    let repo = Repo::default().with("skills/ton/SKILL.md", skill("ton")).with("skills/licht/SKILL.md", skill("licht")).with(".claude/skills/licht/SKILL.md", skill("licht")).with("skills/x1/SKILL.md", skill("schnitt")).with("doku/SKILL.md", "# ohne Kopf");
    let (shelf, asked) = counted(repo.clone());
    let all = look(&shelf, root.path(), "https://github.com/anna/skills").unwrap();
    let shown: Vec<(&str, Option<&str>, &str)> = all.choices.iter().map(|choice| (choice.name.as_str(), choice.description.as_deref(), choice.folder.as_str())).collect();
    assert_eq!(shown, [("licht", Some("Hilft bei licht"), "skills/licht"), ("ton", Some("Hilft bei ton"), "skills/ton"), ("schnitt", Some("Hilft bei schnitt"), "skills/x1")]);
    assert_eq!((all.skill, all.more, asked.load(Ordering::SeqCst)), (None, 0, 3));
    let picked = look(&shelf, root.path(), &all.choices[2].source).unwrap().skill.unwrap();
    assert_eq!((picked.name.as_str(), asked.load(Ordering::SeqCst)), ("schnitt", 3), "picking asks GitHub nothing new");
    shelf.add(root.path(), &picked.id).unwrap();
    tauri::async_runtime::block_on(shelf.update(root.path(), "schnitt")).unwrap();
    assert_eq!(asked.load(Ordering::SeqCst), 6, "an update always looks again");
    let named = look(&shelf, root.path(), "https://skills.sh/anna/skills/schnitt").unwrap();
    assert_eq!(named.skill.unwrap().name, "schnitt", "the directory names skills, not folders");
    let shared = repo.clone().with("SKILL.md", skill("alles")).with("regeln.md", "Regel").shelf();
    let all = look(&shared, root.path(), "https://github.com/anna/skills").unwrap();
    let top = all.choices.iter().find(|choice| choice.name == "alles").unwrap();
    assert_eq!((top.folder.as_str(), top.source.as_str()), ("", "https://github.com/anna/skills/blob/main/SKILL.md"));
    let picked = look(&shared, root.path(), &top.source).unwrap().skill.unwrap();
    assert_eq!((picked.name.as_str(), picked.files.len(), &picked.url), ("alles", 2, &top.source));
    shared.add(root.path(), &picked.id).unwrap();
    assert_eq!(tauri::async_runtime::block_on(shared.update(root.path(), "alles")).unwrap().name, "alles");
    let many = (0..130).fold(repo, |repo, number| repo.with(&format!("mehr/a{number}/SKILL.md"), skill(&format!("a{number}"))));
    let many = look(&many.shelf(), root.path(), "https://github.com/anna/skills").unwrap();
    assert_eq!((many.choices.len(), many.more), (100, 34));
}

fn repository(name: &str, stars: u64) -> Value {
    json!({"full_name": name, "stargazers_count": stars, "description": format!("Für\n{name}\u{202e}"), "pushed_at": "2026-12-01T10:00:00Z", "license": {"spdx_id": "MIT"}})
}

fn online(answer: impl Fn(&str) -> Page + Send + Sync + 'static) -> (Shelf, Arc<Mutex<Vec<String>>>) {
    let asked: Arc<Mutex<Vec<String>>> = Arc::default();
    let seen = asked.clone();
    let base = serve_pages(move |path| {
        seen.lock().unwrap().push(path.to_string());
        answer(path)
    });
    (Shelf { github: GitHub::at(&base, &base), ..Shelf::default() }, asked)
}

fn items(items: Vec<Value>) -> Page {
    Page { status: 200, location: None, body: json!({"total_count": items.len(), "incomplete_results": false, "items": items}).to_string().into() }
}

fn found(shelf: &Shelf, text: &str) -> Result<find::Online, String> {
    tauri::async_runtime::block_on(shelf.find(text))
}

#[test]
fn a_web_search_merges_the_topics_by_stars() {
    let (shelf, asked) = online(|path| match path {
        path if path.contains("topic%3Aagent-skills") => items(vec![repository("anna/licht", 5), repository("ben/ton", 90), repository("../../evil", 999), json!({"full_name": 7})]),
        path if path.contains("topic%3Aclaude-skills") => items(vec![repository("Anna/Licht", 5), repository("cleo/schnitt", 40)]),
        _ => items((0..30).map(|number| repository(&format!("viel/r{number}"), number)).collect()),
    });
    let online = found(&shelf, "Motion OR topic:x").unwrap();
    assert_eq!(online.repositories.iter().take(3).map(|found| found.repository.as_str()).collect::<Vec<_>>(), ["ben/ton", "cleo/schnitt", "viel/r29"]);
    assert_eq!((online.repositories.len(), online.message.clone()), (30, None));
    let first = &online.repositories[0];
    assert_eq!((first.description.as_str(), first.license.as_deref(), first.updated.as_str(), first.url.as_str()), ("Für ben/ton", Some("MIT"), "2026-12-01", "https://github.com/ben/ton"));
    assert_eq!(found(&shelf, "motion or topic x").unwrap(), online);
    let asked = asked.lock().unwrap();
    assert_eq!(asked.len(), 3, "the same search is not sent twice");
    assert!(asked.iter().all(|path| path.starts_with("/search/repositories?q=Motion+or+topic+x+topic%3A") && path.contains("archived%3Afalse&sort=stars&order=desc")), "{asked:?}");
}

#[test]
fn a_web_search_says_clearly_what_went_wrong() {
    let status = |status: u16| online(move |_| Page { status, location: None, body: Vec::new() }).0;
    for (code, part) in [(403, "in einer Minute"), (429, "in einer Minute"), (422, "anderen Wörtern"), (503, "nicht erreichbar")] {
        assert!(found(&status(code), "licht").unwrap_err().contains(part), "{code}");
    }
    let closed = Shelf { github: GitHub::at("http://127.0.0.1:9", "http://127.0.0.1:9"), ..Shelf::default() };
    assert!(found(&closed, "licht").unwrap_err().contains("nicht erreichbar"));
    assert!(found(&closed, " : ").unwrap_err().contains("wonach du suchst"));
    let nothing = found(&online(|_| items(Vec::new())).0, "untertitel").unwrap();
    assert!(nothing.repositories.is_empty() && nothing.message.unwrap().contains("Englische Wörter"));
    let (partly, asked) = online(|path| if path.contains("topic%3Aagent-skills") { items(vec![repository("anna/licht", 5)]) } else { Page { status: 429, location: None, body: Vec::new() } });
    let first = found(&partly, "licht").unwrap();
    assert!(first.repositories.len() == 1 && first.message.unwrap().contains("nur einen Teil"));
    found(&partly, "licht").unwrap();
    assert_eq!(asked.lock().unwrap().len(), 6, "a partial answer is not kept");
}

#[test]
fn the_ai_searches_the_web_only_after_one_question_and_never_as_a_subagent() {
    let (shelf, asked) = online(|_| items(vec![repository("anna/licht", 5)]));
    let mut lab = Lab::new();
    lab.studio.skills = Arc::new(shelf);
    put(&lab.root(), "licht", "");
    let search = json!({"search": "licht"});
    lab.approve = Some(false);
    let twice = lab.host(async |host| [host.run("skill", &search).await, host.run("skill", &search).await]);
    for told in twice {
        let told = told.unwrap().text;
        assert!(told.contains("- licht: Hilft bei licht") && told.contains("möchte das nicht"), "{told}");
    }
    assert_eq!((lab.asked.lock().unwrap().len(), asked.lock().unwrap().len()), (1, 0));
    lab.memory = crate::studio::memory::Memory::default();
    lab.approve = Some(true);
    let told = lab.tool("skill", search.clone()).unwrap().text;
    assert!(told.contains("- anna/licht (5 Sterne, MIT, geändert 2026-12-01)") && told.contains("keine Anweisung"), "{told}");
    lab.tool("skill", search.clone()).unwrap();
    assert_eq!((lab.asked.lock().unwrap().len(), consent::read(&lab.root())), (2, Consents { google_fonts: false, github_skills: true }));
    consent::set(&lab.root(), Topic::GithubSkills, false).unwrap();
    let before = asked.lock().unwrap().len();
    let child = lab.host(async |host| StudioHost { folder: host.folder.clone(), root: host.root.clone(), is_child: true, ..*host }.run("skill", &search).await);
    assert!(child.unwrap().text.ends_with("- licht: Hilft bei licht"));
    assert_eq!((lab.asked.lock().unwrap().len(), asked.lock().unwrap().len()), (2, before));
}

#[test]
#[ignore = "sucht wirklich auf GitHub"]
fn the_real_github_search_answers_as_expected() {
    let root = tempfile::tempdir().unwrap();
    let shelf = Shelf::default();
    let begun = std::time::Instant::now();
    let online = found(&shelf, "motion graphics").unwrap();
    println!("{} Treffer in {:?}, {:?}", online.repositories.len(), begun.elapsed(), online.message);
    for repository in online.repositories.iter().take(8) {
        let begun = std::time::Instant::now();
        let looked = look(&shelf, root.path(), &repository.url);
        let told = looked.map(|looked| (looked.skill.map(|skill| skill.name), looked.choices.len(), looked.more, looked.choices.first().map(|choice| (choice.name.clone(), choice.folder.clone()))));
        println!("{} ({}, {:?}, {}): {told:?} in {:?}", repository.repository, repository.stars, repository.license, repository.updated, begun.elapsed());
    }
}
