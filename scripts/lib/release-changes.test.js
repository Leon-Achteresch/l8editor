// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { changeLevel, classifyChange, collectChanges } from "./release-changes.mjs";

const shipped = ["src/editor/Editor.tsx"];

describe("classifying a commit", () => {
  it.each([
    ["Add a colour wheel", "new"], ["feat(export): AV1", "new"], ["Fix the export", "fixed"], ["fix: crash", "fixed"],
    ["Prevent a lost project", "fixed"], ["Move the playhead", "improved"], ["perf: faster scrubbing", "improved"],
    ["Feat: masks", "new"], ["Fix(export): crash", "fixed"], ["security: close a hole", "fixed"], ["chore(deps): bump tauri", "improved"], ["wip: anything", "improved"],
  ])("reads %s as %s", (subject, kind) => {
    expect(classifyChange({ subject, files: shipped })).toMatchObject({ kind, breaking: false });
  });
  it.each([
    ["Add a guide", "", ["docs/guide.md", "README.md"]],
    ["Add a check", "", ["src/editor/Editor.test.tsx", "src-tauri/src/ai/tests.rs", "src-tauri/engine/crates/geom/tests/a.rs", "scripts/a.mjs"]],
    ["Record release 1.6.0", "Release-Notes: none", ["package.json", "src-tauri/Cargo.toml"]],
    ["docs: explain", "", shipped],
    ["Empty commit", "", []],
  ])("ignores %s", (subject, body, files) => {
    expect(classifyChange({ subject, body, files })).toBeNull();
  });
  it("shortens only known prefixes", () => {
    const title = (subject) => classifyChange({ subject, files: shipped }).title;
    expect(title("Fix(export): crash")).toBe("crash");
    expect(title("Timeline: fix the drag")).toBe("Timeline: fix the drag");
    expect(title("constructor: odd")).toBe("constructor: odd");
  });
  it("raises the major version only for marked breaking changes", () => {
    const change = (subject, body) => classifyChange({ subject, body, files: shipped });
    expect(["security: Check names", "Refuse files outside the project", "Ask before agents look around", "Harden project import", "Pause between two confirmations"].map((subject) => change(subject).security)).toEqual([true, true, true, true, true]);
    expect(change("Close a gap", "Release-Notes: security").security).toBe(true);
    expect(change("Pack a project with its media into one file and unpack it safely").security).toBe(false);
    expect(changeLevel([change("feat!: new project format")])).toBe("major");
    expect(changeLevel([change("chore!: drop old projects")])).toBe("major");
    expect(changeLevel([change("Fix export", "BREAKING CHANGE: old files no longer open")])).toBe("major");
    expect(changeLevel([change("Fix export"), change("Add masks")])).toBe("minor");
    expect(changeLevel([change("Fix breaking change: text")])).toBe("patch");
  });
});

describe("reading the history", () => {
  let repository;
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd: repository, encoding: "utf8" });
  const commit = async (file, message) => {
    await writeFile(join(repository, file), message);
    git("add", "-A");
    git("commit", "--quiet", "--cleanup=verbatim", "--message", message);
    return git("rev-parse", "HEAD").trim();
  };
  beforeAll(async () => {
    repository = await mkdtemp(join(tmpdir(), "l8-changes-"));
    await mkdir(join(repository, "src"));
    git("init", "--quiet", "--initial-branch=main");
    await commit("src/start.ts", "Start");
    git("tag", "v1.0.0");
  });
  afterAll(() => rm(repository, { recursive: true, force: true }));

  it("keeps special characters, skips reverted pairs and reads pull request titles", async () => {
    await commit("src/ä ö.ts", "Add \"Übergänge\" $(whoami) `id` 🎬 %s\u001f\n\nBody with\n\nblank lines");
    const reverted = await commit("src/bad.ts", "Add a broken effect");
    await commit("src/bad.ts", `Revert "Add a broken effect"\n\nThis reverts commit ${reverted}.`);
    git("switch", "--quiet", "--create", "feat/x");
    await commit("src/x.ts", "Fix x");
    git("switch", "--quiet", "main");
    git("merge", "--quiet", "--no-ff", "feat/x", "-m", "Merge pull request #1 from owner/feat/x\n\nRepair x for everyone");
    git("commit", "--quiet", "--allow-empty", "-m", "Trigger a build");
    const { changes, pullRequests } = collectChanges(repository, ["v1.0.0..HEAD"]);
    expect(changes.map(({ title }) => title)).toEqual(["Fix x", "Add \"Übergänge\" $(whoami) `id` 🎬 %s\u001f"]);
    expect(changes[1].body).toBe("Body with\n\nblank lines");
    expect(pullRequests).toEqual(["Repair x for everyone"]);
  });
  it("finds nothing when no commit was added", () => {
    expect(collectChanges(repository, ["HEAD..HEAD"])).toEqual({ changes: [], pullRequests: [] });
  });
});
