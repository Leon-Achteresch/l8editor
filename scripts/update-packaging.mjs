import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { packagingFiles } from "./lib/packaging.mjs";

const REPOSITORY = "Leon-Achteresch/l8editor";
const [tag] = process.argv.slice(2);
const view = ["release", "view", ...(tag ? [tag] : []), "--repo", REPOSITORY, "--json", "tagName,isDraft,isPrerelease,assets"];
const release = JSON.parse(execFileSync("gh", view, { encoding: "utf8" }));
for (const [path, content] of Object.entries(packagingFiles(release))) {
  const file = new URL(`../${path}`, import.meta.url);
  await mkdir(new URL(".", file), { recursive: true });
  await writeFile(file, content);
  console.log(path);
}
console.log(`Package manifests describe ${release.tagName}. Nothing was submitted.`);
