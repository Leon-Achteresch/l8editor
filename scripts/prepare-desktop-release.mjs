import { readFile, writeFile } from "node:fs/promises";
import { desktopReleaseConfig } from "./lib/desktop-release-config.mjs";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const config = JSON.parse(await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const cargo = await readFile(new URL("../src-tauri/Cargo.toml", import.meta.url), "utf8");
const releaseConfig = desktopReleaseConfig(process.env, {
  package: packageJson.version, tauri: config.version, cargo: cargo.match(/^version = "([^"]+)"/m)?.[1],
});
await writeFile(new URL("../src-tauri/tauri.release.conf.json", import.meta.url), `${JSON.stringify(releaseConfig, null, 2)}\n`);
console.log(`Release v${packageJson.version}: signed updates via GitHub Releases configured.`);
