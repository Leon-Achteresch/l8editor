import { readFile, writeFile } from "node:fs/promises";
import { requireStableVersion } from "./desktop-release-version.mjs";

// CI materializes the same version in every build without adding bot commits to main.
export async function setDesktopVersion(root, version) {
  requireStableVersion(version);
  const packageUrl = new URL("package.json", root);
  const tauriUrl = new URL("src-tauri/tauri.conf.json", root);
  const cargoUrl = new URL("src-tauri/Cargo.toml", root);
  const lockUrl = new URL("src-tauri/Cargo.lock", root);
  const [packageText, tauriText, cargoText, lockText] = await Promise.all([packageUrl, tauriUrl, cargoUrl, lockUrl].map((url) => readFile(url, "utf8")));
  const cargoPattern = /(\[package\][\s\S]*?^version = ")[^"]+("$)/m;
  const lockPattern = /(\[\[package\]\]\r?\nname = "l8editor"\r?\nversion = ")[^"]+("\r?\n)/;
  if (!cargoPattern.test(cargoText) || !lockPattern.test(lockText)) throw new Error("Cannot locate desktop package versions.");
  await writeFile(packageUrl, `${JSON.stringify({ ...JSON.parse(packageText), version }, null, 2)}\n`);
  await writeFile(tauriUrl, `${JSON.stringify({ ...JSON.parse(tauriText), version }, null, 2)}\n`);
  await writeFile(cargoUrl, cargoText.replace(cargoPattern, (_, start, end) => `${start}${version}${end}`));
  await writeFile(lockUrl, lockText.replace(lockPattern, (_, start, end) => `${start}${version}${end}`));
}
