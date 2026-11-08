import { appendFile, readFile } from "node:fs/promises";
import { selectReleaseVersion } from "./lib/desktop-release-version.mjs";
import { setDesktopVersion } from "./lib/set-desktop-version.mjs";
import { execFileSync } from "node:child_process";
import { prepareGitHubRelease } from "./lib/github-desktop-release.mjs";

if (!process.env.GITHUB_OUTPUT) throw new Error("Run this script in GitHub Actions with GITHUB_OUTPUT configured.");

const { version: minimumVersion } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const releases = JSON.parse(execFileSync("gh", ["api", `repos/${process.env.GITHUB_REPOSITORY}/releases?per_page=100`], { encoding: "utf8" }));
const version = selectReleaseVersion(minimumVersion, process.env.GITHUB_SHA, releases);
await setDesktopVersion(new URL("../", import.meta.url), version);
const release = await prepareGitHubRelease({
  repository: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN,
  sha: process.env.GITHUB_SHA, version,
});
if (!Number.isSafeInteger(release.id)) throw new Error("GitHub returned an invalid release ID.");
await appendFile(process.env.GITHUB_OUTPUT, `release_id=${release.id}\nversion=${version}\n`);
console.log(`Release draft v${version} is ready for this commit.`);
