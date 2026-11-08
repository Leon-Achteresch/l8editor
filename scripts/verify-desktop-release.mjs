import { execFileSync } from "node:child_process";
import { verifyArtifactSignature } from "./lib/desktop-artifact-signature.mjs";
import { verifyReleaseManifest } from "./lib/desktop-release-manifest.mjs";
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
  const artifacts = verifyReleaseManifest(manifest, release, { repository, version: packageJson.version });
  const publicKey = process.env.TAURI_UPDATER_PUBLIC_KEY;
  if (!publicKey) throw new Error("TAURI_UPDATER_PUBLIC_KEY is required for artifact verification.");
  for (const { assetName, signature } of artifacts) {
    execFileSync("gh", ["release", "download", tag, "--repo", repository, "--pattern", assetName, "--dir", directory, "--clobber"]);
    execFileSync("gh", ["release", "download", tag, "--repo", repository, "--pattern", `${assetName}.sig`, "--dir", directory, "--clobber"]);
    const detachedSignature = await readFile(join(directory, `${assetName}.sig`), "utf8");
    verifyArtifactSignature(await readFile(join(directory, assetName)), signature, publicKey);
    if (detachedSignature.trim() !== signature) throw new Error(`Signature mismatch: ${assetName}`);
  }
  console.log(`All four signed platforms verified. Ready to publish: ${release.url}`);
} finally { await rm(directory, { recursive: true, force: true }); }
