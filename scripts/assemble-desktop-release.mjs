import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { releaseHistorySchema } from "../src/features/release-notes/lib/release-notes-schema.ts";
import { verifyArtifactSignature } from "./lib/desktop-artifact-signature.mjs";
import { checkInstallers, updateManifest } from "./lib/desktop-release-bundle.mjs";
import { verifyReleaseManifest } from "./lib/desktop-release-manifest.mjs";
import { requireStableVersion } from "./lib/desktop-release-version.mjs";

const SOURCE = "installers";
const TARGET = "release";
const { GITHUB_REPOSITORY: repository, RELEASE_VERSION: version, TAURI_UPDATER_PUBLIC_KEY: publicKey } = process.env;
if (!repository || !publicKey) throw new Error("GITHUB_REPOSITORY and TAURI_UPDATER_PUBLIC_KEY are required.");
requireStableVersion(version);

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const built = await readdir(SOURCE);
const checksums = new Map();
for (const name of built.filter((file) => file.startsWith("SHA256SUMS-"))) {
  for (const line of (await readFile(`${SOURCE}/${name}`, "utf8")).split("\n").filter(Boolean)) {
    const [hash, file] = line.split(/\s+\*?/);
    checksums.set(file, hash);
  }
}
const files = built.filter((file) => !file.startsWith("SHA256SUMS-"));
checkInstallers(version, files);

const assets = [];
const signatures = {};
async function describe(name, bytes) {
  assets.push({ name, size: bytes.length, digest: `sha256:${sha256(bytes)}` });
}
await mkdir(TARGET, { recursive: true });
for (const name of files.sort()) {
  const bytes = await readFile(`${SOURCE}/${name}`);
  if (checksums.get(name) !== sha256(bytes)) throw new Error(`${name} changed after it was tested.`);
  if (name.endsWith(".sig")) signatures[name.slice(0, -".sig".length)] = bytes.toString("utf8");
  await describe(name, bytes);
}
const history = releaseHistorySchema.parse(JSON.parse(await readFile("release-notes.json", "utf8")));
const manifest = updateManifest({ repository, version, signatures, history, publishedAt: new Date().toISOString() });
const release = { tagName: `v${version}`, isDraft: true, isPrerelease: false, assets };
for (const { assetName, signature } of verifyReleaseManifest(manifest, release, { repository, version })) {
  verifyArtifactSignature(await readFile(`${SOURCE}/${assetName}`), signature, publicKey);
}

for (const name of files) await rename(`${SOURCE}/${name}`, `${TARGET}/${name}`);
async function addGenerated(name, content) {
  await writeFile(`${TARGET}/${name}`, content);
  await describe(name, Buffer.from(content));
}
await addGenerated("latest.json", `${JSON.stringify(manifest, null, 2)}\n`);
await addGenerated("release-notes.json", `${JSON.stringify(history, null, 2)}\n`);
await addGenerated("SHA256SUMS", assets.map(({ name, digest }) => `${digest.slice("sha256:".length)}  ${name}\n`).join(""));
await writeFile("release.json", `${JSON.stringify(release, null, 2)}\n`);
console.log(`l8editor ${version} is complete: ${assets.length} files, every update signature matches the key in the installed app.`);
