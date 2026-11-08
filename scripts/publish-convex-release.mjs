import { execFileSync } from "node:child_process";
import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import { join, basename } from "node:path";
import { tmpdir } from "node:os";

import { matchesPublishedRelease } from "./lib/published-desktop-release.mjs";
import { parseConvexCommandOutput } from "./lib/convex-command-output.mjs";

const version = JSON.parse(await readFile(new URL("../package.json", import.meta.url))).version;
const directory = await mkdtemp(join(tmpdir(), "l8-convex-release-"));
function run(name, args) {
  return parseConvexCommandOutput(execFileSync("bunx", ["convex", "run", "--prod", name, JSON.stringify(args)], { encoding: "utf8" }));
}
async function upload(name) {
  const url = run("desktopReleases:uploadUrl", {});
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: await readFile(join(directory, name)) });
  if (!response.ok) throw new Error(`Upload failed: ${name}`);
  return (await response.json()).storageId;
}
async function publish() {
  execFileSync("gh", ["release", "download", `v${version}`, "--dir", directory]);
  const manifest = JSON.parse(await readFile(join(directory, "latest.json"), "utf8"));
  if (manifest.version !== version) throw new Error("Version mismatch");
  const existing = run("desktopReleases:read", { version });
  if (existing) {
    if (!matchesPublishedRelease(existing, manifest)) {
      throw new Error("Published Convex release does not match the verified manifest");
    }
    console.log(`Release ${version} is already published to Convex Storage`);
    return;
  }
  const assets = [];
  for (const platform of ["darwin-aarch64", "darwin-x86_64", "windows-x86_64", "linux-x86_64"]) {
    const entry = manifest.platforms[platform];
    if (!entry) throw new Error(`Missing ${platform}`);
    const name = decodeURIComponent(basename(new URL(entry.url).pathname));
    const signature = (await readFile(join(directory, `${name}.sig`), "utf8")).trim();
    if (signature !== entry.signature.trim()) throw new Error(`Signature mismatch: ${platform}`);
    const storageId = await upload(name);
    let installerId = storageId;
    if (platform.startsWith("darwin-")) {
      const arch = platform === "darwin-aarch64" ? "aarch64" : "x64";
      const installers = (await readdir(directory)).filter((file) => file.endsWith(`_${arch}.dmg`));
      if (installers.length !== 1) throw new Error(`Missing unambiguous macOS installer: ${platform}`);
      installerId = await upload(installers[0]);
    }
    assets.push({ platform, storageId, installerId, signature });
  }
  run("desktopReleases:publish", { version, notes: manifest.notes ?? "", assets });
  console.log(`Published ${version} to Convex Storage`);
}
try { await publish(); }
finally { await rm(directory, { recursive: true, force: true }); }
