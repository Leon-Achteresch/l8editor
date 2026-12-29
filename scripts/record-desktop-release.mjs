import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { compareVersions } from "../src/features/release-notes/lib/compare-versions.ts";
import { packagingFiles, recordsNewerRelease } from "./lib/packaging.mjs";
import { setDesktopVersion } from "./lib/set-desktop-version.mjs";

const PUSH_ATTEMPTS = 5;
const NOTES = "src/features/release-notes/release-notes.json";
const VERSION_FILES = ["package.json", "src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock"];
const [bundle, branch] = process.argv.slice(2);
if (!bundle) throw new Error("Usage: bun scripts/record-desktop-release.mjs <release bundle> [branch to push]");

if (!process.env.GITHUB_ACTIONS) throw new Error("This script overwrites the checkout. Run it only in GitHub Actions.");

const root = new URL("../", import.meta.url);
const cwd = fileURLToPath(root);
const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
const release = { ...JSON.parse(await readFile(`${bundle}/release.json`, "utf8")), isDraft: false };
const version = release.tagName.slice(1);

async function writeRecord() {
  if (recordsNewerRelease(await readFile(new URL("packaging/scoop/l8editor.json", root), "utf8"), version)) return "";
  const files = packagingFiles(release);
  for (const [path, content] of Object.entries(files)) {
    const file = new URL(path, root);
    await mkdir(new URL(".", file), { recursive: true });
    await writeFile(file, content);
  }
  await copyFile(`${bundle}/release-notes.json`, new URL(NOTES, root));
  const { version: current } = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
  if (compareVersions(version, current) > 0) await setDesktopVersion(root, version);
  git("add", "--", NOTES, ...VERSION_FILES, ...Object.keys(files));
  return git("diff", "--cached", "--stat").trim();
}

async function push() {
  for (let attempt = 1; attempt <= PUSH_ATTEMPTS; attempt += 1) {
    git("fetch", "origin", branch);
    git("reset", "--hard", `origin/${branch}`);
    const changes = await writeRecord();
    if (!changes) return "The branch already records this or a newer release.";
    git("commit", "--message", `Record release ${version} with its notes and package manifests`, "--message", "Release-Notes: none");
    try {
      git("push", "origin", `HEAD:${branch}`);
      return changes;
    } catch (error) {
      if (attempt === PUSH_ATTEMPTS) throw error;
    }
  }
  return "";
}

console.log(branch ? await push() : `Rehearsal, nothing was committed:\n${await writeRecord()}`);
if (!branch) git("reset", "--quiet");
