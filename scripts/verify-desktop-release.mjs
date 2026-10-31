import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const tag = `v${packageJson.version}`;
const repository = process.env.GITHUB_REPOSITORY;
if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error("GITHUB_REPOSITORY is required.");
const release = JSON.parse(execFileSync("gh", ["release", "view", tag, "--repo", repository, "--json", "isDraft,isPrerelease,assets,url"], { encoding: "utf8" }));
if (!release.isDraft || release.isPrerelease) throw new Error("Release must remain a stable draft until verification is complete.");
const directory = await mkdtemp(join(tmpdir(), "l8-release-"));
try {
  execFileSync("gh", ["release", "download", tag, "--repo", repository, "--pattern", "latest.json", "--dir", directory]);
  const manifest = JSON.parse(await readFile(join(directory, "latest.json"), "utf8"));
  if (manifest.version !== packageJson.version) throw new Error("Release manifest version mismatch.");
  for (const platform of ["darwin-aarch64", "darwin-x86_64", "linux-x86_64", "windows-x86_64"]) {
    const update = manifest.platforms?.[platform];
    if (!update || typeof update.signature !== "string" || !update.signature.trim()) throw new Error(`Missing signed platform: ${platform}`);
    const url = new URL(update.url);
    const expected = `https://github.com/${repository}/releases/download/${tag}/`;
    const assetName = decodeURIComponent(url.pathname.split("/").pop());
    if (!url.href.startsWith(expected) || !release.assets.some((asset) => asset.name === assetName) || !release.assets.some((asset) => asset.name === `${assetName}.sig`)) {
      throw new Error(`Incomplete release artifacts: ${platform}`);
    }
  }
  console.log(`All four signed platforms verified. Review and publish the draft: ${release.url}`);
} finally { await rm(directory, { recursive: true, force: true }); }
