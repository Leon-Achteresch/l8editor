import { execFileSync, spawn } from "node:child_process";
import { chmod, copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { initializeRequest, runBinary } from "../lib/acceptance-smoke.mjs";
import { UPDATER_BINARY, UPDATER_IDENTIFIER } from "./updater-config.mjs";

const PACKAGES = { win32: /-setup\.exe$/, darwin: /\.app\.tar\.gz$/, linux: /\.AppImage$/ };
const OWN_CONSOLE = { detached: process.platform === "win32" };
const SETTINGS_ROOT = {
  win32: () => process.env.APPDATA,
  darwin: () => join(homedir(), "Library/Application Support"),
  linux: () => process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
};

export async function findPackage(directory) {
  const name = (await readdir(directory)).find((file) => PACKAGES[process.platform].test(file));
  if (!name) throw new Error(`No update package in ${directory}.`);
  return resolve(directory, name);
}

export async function installApp(directory) {
  const source = await findPackage(directory);
  if (process.platform === "win32") {
    const target = join(process.env.LOCALAPPDATA, "l8editor-updatertest");
    execFileSync(source, ["/S", `/D=${target}`], { windowsVerbatimArguments: true });
    return join(target, `${UPDATER_BINARY}.exe`);
  }
  const target = join(homedir(), "l8editor-updatertest");
  await mkdir(target, { recursive: true });
  if (process.platform === "darwin") {
    execFileSync("tar", ["-xzf", source, "-C", target]);
    const bundle = (await readdir(target)).find((name) => name.endsWith(".app"));
    return join(target, bundle, "Contents/MacOS", UPDATER_BINARY);
  }
  const binary = join(target, `${UPDATER_BINARY}.AppImage`);
  await copyFile(source, binary);
  await chmod(binary, 0o755);
  return binary;
}

export async function allowRemoteControl(identifier = UPDATER_IDENTIFIER) {
  const directory = join(SETTINGS_ROOT[process.platform](), identifier);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "mcp.json"), JSON.stringify({ enabled: true, mode: "edit" }));
}

export function startApp(binary, env = {}) {
  const child = spawn(binary, [], { env: { ...process.env, ...env }, stdio: "ignore", ...OWN_CONSOLE });
  let running = true;
  child.once("exit", () => { running = false; });
  child.once("error", () => { running = false; });
  return { running: () => running };
}

export function openMcpClient(binary) {
  const child = spawn(binary, ["--mcp"], { stdio: ["pipe", "ignore", "ignore"], ...OWN_CONSOLE });
  child.on("error", () => {});
  child.stdin.on("error", () => {});
  child.stdin.write(initializeRequest());
}

export async function fileState(path) {
  const state = await stat(path).catch(() => null);
  return state && `${state.ino}:${state.size}:${state.mtimeMs}`;
}

export function runningProcesses() {
  const [command, args] = process.platform === "win32" ? ["tasklist", ["/V", "/FO", "CSV"]] : ["ps", ["-axo", "pid,args"]];
  return execFileSync(command, args, { encoding: "utf8" }).split("\n").filter((line) => /l8editor/i.test(line)).join("\n");
}

export function stopApp() {
  const [command, args] = process.platform === "win32" ? ["taskkill", ["/F", "/T", "/IM", `${UPDATER_BINARY}.exe`]] : ["pkill", ["-9", "-f", `^[^ ]*${UPDATER_BINARY}`]];
  try {
    execFileSync(command, args, { stdio: "ignore" });
  } catch {
    return;
  }
}

export async function installedVersion(binary) {
  const { stdout } = await runBinary(binary, ["--version"]);
  return stdout.match(/^l8editor (\S+)$/m)?.[1] ?? null;
}

export async function callTool(binary, name, args) {
  const call = { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } };
  const { stdout } = await runBinary(binary, ["--mcp"], `${initializeRequest()}${JSON.stringify(call)}\n`);
  const reply = stdout.split(/\r?\n/).filter((line) => line.startsWith("{")).map((line) => JSON.parse(line)).find(({ id }) => id === 2);
  return reply?.result && !reply.result.isError ? JSON.stringify(reply.result) : null;
}
