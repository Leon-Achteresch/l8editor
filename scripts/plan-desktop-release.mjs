import { execFileSync } from "node:child_process";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { latestPublishedVersion, selectReleaseVersion } from "./lib/desktop-release-version.mjs";
import { releaseHistorySchema } from "../src/features/release-notes/lib/release-notes-schema.ts";
import { changeLevel, collectChanges } from "./lib/release-changes.mjs";
import { requireMatchingNotes } from "./lib/release-notes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const repository = process.env.GITHUB_REPOSITORY;
if (!repository) throw new Error("GITHUB_REPOSITORY is required.");

const { version: source } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const pages = JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", `repos/${repository}/releases?per_page=100`], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }));
const releases = pages.flat();
const tags = execFileSync("git", ["tag", "--list", "v*"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
const published = latestPublishedVersion(releases);
const { changes, pullRequests } = collectChanges(root, [published ? `v${published}..HEAD` : "HEAD"]);
const summary = [];

async function publishedHistory() {
  const bundled = JSON.parse(await readFile(new URL("../src/features/release-notes/release-notes.json", import.meta.url), "utf8"));
  const asset = releases.find((release) => release.tag_name === `v${published}`)?.assets.find(({ name }) => name === "release-notes.json");
  if (!asset) return bundled;
  const remote = releaseHistorySchema.safeParse(JSON.parse(execFileSync("gh", ["release", "download", `v${published}`, "--repo", repository, "--pattern", asset.name, "--output", "-"], { encoding: "utf8" })));
  if (!remote.success) console.warn("::warning::The notes of the last release are unreadable. Only the notes in the repository are kept.");
  return [...(remote.success ? remote.data : []), ...bundled];
}

if (changes.length) {
  const level = changeLevel(changes);
  const reserved = [...tags, ...releases.map((release) => release.tag_name)].map((tag) => tag.replace(/^v/, ""));
  const version = selectReleaseVersion({ source, published, reserved, level });
  const history = await publishedHistory();
  requireMatchingNotes(history, { published, version, reserved });
  const plan = { version, published, level, date: new Date().toISOString().slice(0, 10), changes, pullRequests, history };
  await writeFile("release-plan.json", `${JSON.stringify(plan, null, 2)}\n`);
  summary.push(`## l8editor ${version}`, "", `${changes.length} changes since ${published ?? "the beginning"}, level ${level}.`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `release=true\nversion=${version}\npublished=${published ?? ""}\n`);
} else {
  summary.push("## Nothing to release", "", `No change since ${published ?? "the beginning"} reaches the app.`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "release=false\n");
}
console.log(summary.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary.join("\n")}\n`);
