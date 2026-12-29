import { execFileSync } from "node:child_process";
import { appendFile, readFile } from "node:fs/promises";
import { githubApi } from "./lib/github-api.mjs";
import { publishRelease } from "./lib/publish-release.mjs";

const { GITHUB_REPOSITORY: repository, GH_TOKEN: token, GITHUB_SHA: sha, PUBLISHED_VERSION: expected } = process.env;

const { published, message } = await publishRelease({
  api: githubApi({ repository, token }),
  upload: (tag, names) => execFileSync("gh", ["release", "upload", tag, "--repo", repository, ...names.map((name) => `release/${name}`)], { stdio: "inherit" }),
  release: JSON.parse(await readFile("release.json", "utf8")),
  body: await readFile("release-notes.md", "utf8"),
  sha,
  expected: expected || null,
  rehearsal: process.argv.includes("--rehearsal"),
});
console.log(message);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${message}\n`);
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `published=${published}\n`);
