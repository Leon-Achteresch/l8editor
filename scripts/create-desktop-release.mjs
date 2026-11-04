import { appendFile, readFile } from "node:fs/promises";
import { prepareGitHubRelease } from "./lib/github-desktop-release.mjs";

if (!process.env.GITHUB_OUTPUT) throw new Error("Run this script in GitHub Actions with GITHUB_OUTPUT configured.");

const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const release = await prepareGitHubRelease({
  repository: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN,
  sha: process.env.GITHUB_SHA, version,
});
if (!Number.isSafeInteger(release.id)) throw new Error("GitHub returned an invalid release ID.");
await appendFile(process.env.GITHUB_OUTPUT, `release_id=${release.id}\n`);
console.log(`Release draft v${version} is ready for this commit.`);
