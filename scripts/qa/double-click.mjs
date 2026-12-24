import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { allowRemoteControl, callTool, runningProcesses } from "./updater-app.mjs";

const TIMEOUT_MS = 120_000;
const SAMPLE = fileURLToPath(new URL("../../tests/installer/double-click.ecproj", import.meta.url));
const OPEN = {
  win32: (file) => ["cmd", ["/d", "/c", "start", '""', `"${file}"`], { windowsVerbatimArguments: true }],
  darwin: (file) => ["open", [file]],
  linux: (file) => ["gio", ["open", file]],
};

function stop(binary) {
  const name = basename(binary);
  const [command, args] = process.platform === "win32" ? ["taskkill", ["/F", "/T", "/IM", name]] : ["pkill", ["-9", "-f", `^(${dirname(binary)}/)?${name}( |$)`]];
  try {
    execFileSync(command, args, { stdio: "ignore" });
  } catch {
    return;
  }
}

export async function openProjectByDoubleClick(binary, identifier) {
  await allowRemoteControl(identifier);
  const project = join(await mkdtemp(join(tmpdir(), "l8editor ")), "Größe & Titel.ecproj");
  await copyFile(SAMPLE, project);
  const [command, args, options] = OPEN[process.platform](project);
  execFileSync(command, args, { stdio: "inherit", ...options });
  try {
    const deadline = Date.now() + TIMEOUT_MS;
    while (Date.now() < deadline) {
      const opened = await callTool(binary, "get_project", {}).catch(() => null);
      if (opened?.normalize("NFC").includes(basename(project))) return;
      await sleep(1000);
    }
    throw new Error(`A double-click on a project did not open it in ${binary}.\n${runningProcesses()}`);
  } finally {
    stop(binary);
  }
}

async function builtIdentifier() {
  const files = [fileURLToPath(new URL("../../src-tauri/tauri.conf.json", import.meta.url)), process.env.TAURI_CONFIG_FILE].filter(Boolean);
  const identifiers = await Promise.all(files.map(async (file) => JSON.parse(await readFile(file, "utf8")).identifier));
  return identifiers.filter(Boolean).at(-1);
}

if (import.meta.main) {
  const [binary] = process.argv.slice(2);
  if (!process.env.GITHUB_ACTIONS) throw new Error("This test starts and stops the installed app. Run it only on a disposable CI machine.");
  if (!binary) throw new Error("Usage: bun scripts/qa/double-click.mjs <installed binary>");
  await openProjectByDoubleClick(binary, await builtIdentifier());
  console.log("ok   a double-clicked project opens in the app");
}
