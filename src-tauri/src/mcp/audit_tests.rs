use super::*;

#[test]
fn tail_returns_newest_entries_first_and_skips_broken_lines() {
    let dir = tempfile::tempdir().unwrap();
    assert!(tail(dir.path(), 10).unwrap().is_empty());
    for tool in ["first", "second", "third"] {
        record(dir.path(), &AuditEntry::now(tool, Some(Tier::Read), Outcome::Ok)).unwrap();
    }
    std::fs::OpenOptions::new().append(true).open(audit_path(dir.path())).unwrap().write_all(b"{broken\n").unwrap();
    let tools: Vec<String> = tail(dir.path(), 2).unwrap().into_iter().map(|entry| entry.tool).collect();
    assert_eq!(tools, ["third", "second"]);
}

#[test]
fn clear_removes_the_log_and_tolerates_a_missing_file() {
    let dir = tempfile::tempdir().unwrap();
    record(dir.path(), &AuditEntry::now("get_project", None, Outcome::Unavailable)).unwrap();
    clear(dir.path()).unwrap();
    assert!(tail(dir.path(), 10).unwrap().is_empty());
    clear(dir.path()).unwrap();
}

#[test]
fn tail_reads_only_the_end_of_a_large_log() {
    let dir = tempfile::tempdir().unwrap();
    let filler = AuditEntry::now("filler", Some(Tier::Read), Outcome::Ok);
    let mut line = serde_json::to_vec(&filler).unwrap();
    line.push(b'\n');
    let mut bytes = line.repeat((TAIL_BYTES as usize / line.len()) * 2);
    bytes.extend_from_slice(&[0xff, b'\n']);
    std::fs::write(audit_path(dir.path()), &bytes).unwrap();
    record(dir.path(), &AuditEntry::now("latest", None, Outcome::Failed)).unwrap();
    let entries = tail(dir.path(), 500).unwrap();
    assert_eq!(entries[0].tool, "latest");
    assert!(entries.len() <= TAIL_BYTES as usize / line.len());
    assert!(entries[1..].iter().all(|entry| entry.tool == "filler"));
}

#[cfg(unix)]
#[test]
fn tail_reports_unreadable_logs() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::create_dir(audit_path(dir.path())).unwrap();
    assert!(tail(dir.path(), 10).is_err());
}
