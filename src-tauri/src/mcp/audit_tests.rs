use super::*;

#[test]
fn tail_returns_newest_entries_first_and_skips_broken_lines() {
    let dir = tempfile::tempdir().unwrap();
    assert!(tail(dir.path(), 10).is_empty());
    for tool in ["first", "second", "third"] {
        record(dir.path(), &AuditEntry::now(tool, Some(Tier::Read), Outcome::Ok)).unwrap();
    }
    std::fs::OpenOptions::new().append(true).open(audit_path(dir.path())).unwrap().write_all(b"{broken\n").unwrap();
    let tools: Vec<String> = tail(dir.path(), 2).into_iter().map(|entry| entry.tool).collect();
    assert_eq!(tools, ["third", "second"]);
}

#[test]
fn clear_removes_the_log_and_tolerates_a_missing_file() {
    let dir = tempfile::tempdir().unwrap();
    record(dir.path(), &AuditEntry::now("get_project", None, Outcome::Unavailable)).unwrap();
    clear(dir.path()).unwrap();
    assert!(tail(dir.path(), 10).is_empty());
    clear(dir.path()).unwrap();
}
