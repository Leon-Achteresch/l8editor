import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { openProjectByDoubleClick } from "./double-click.mjs";
import { allowRemoteControl, callTool, fileState, findPackage, installApp, installedVersion, openMcpClient, runningProcesses, startApp, stopApp } from "./updater-app.mjs";
import { NEW_VERSION, OLD_VERSION, UPDATER_IDENTIFIER } from "./updater-config.mjs";
import { startUpdateServer } from "./updater-server.mjs";

const START_TIMEOUT_MS = 90_000;
const INSTALL_TIMEOUT_MS = 150_000;
const SETTLE_MS = 12_000;
const COMPOSITION = "Ungespeicherte Arbeit";
const [oldDirectory, newDirectory, fullDisk] = process.argv.slice(2);
if (!process.env.GITHUB_ACTIONS) throw new Error("This test installs an app. Run it only on a disposable CI machine.");
if (!oldDirectory || !newDirectory || !fullDisk) throw new Error("Usage: bun scripts/qa/updater-e2e.mjs <old> <new> <full disk>");

async function until(description, condition, timeoutMs = START_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await sleep(500);
  }
  throw new Error(`Timed out: ${description}`);
}

function expectEqual(actual, expected, description) {
  if (actual !== expected) throw new Error(`${description}: ${actual} instead of ${expected}`);
}

const packageFile = await findPackage(newDirectory);
const update = { bytes: await readFile(packageFile), signature: (await readFile(`${packageFile}.sig`, "utf8")).trim() };
const damaged = Buffer.from(update.bytes);
damaged[damaged.length - 1] ^= 1;
await allowRemoteControl();
const binary = await installApp(oldDirectory);
expectEqual(await installedVersion(binary), OLD_VERSION, "Installed version");

async function keepsOldVersion({ server, env, prepare = async () => {}, check = async () => {} }) {
  const app = startApp(binary, env);
  await until("the app answers", () => callTool(binary, "get_project", {}));
  await prepare();
  if (server) await until("the app downloads the update", () => server.downloads() > 0);
  await sleep(SETTLE_MS);
  expectEqual(app.running(), true, "App still running");
  await check();
  stopApp();
  expectEqual(await installedVersion(binary), OLD_VERSION, "Version afterwards");
}

async function replaced(path) {
  const before = await fileState(path);
  await until("the installed file is replaced", async () => ![before, null].includes(await fileState(path)), INSTALL_TIMEOUT_MS);
  let last;
  await until("the installed file is complete", async () => {
    const previous = last;
    last = await fileState(path);
    await sleep(3000);
    return last !== null && last === previous;
  });
}

async function withServer(offer, options, run) {
  const server = await startUpdateServer(offer, options);
  try {
    await run(server);
  } finally {
    await server.stop();
  }
}

const scenarios = {
  "no network": () => keepsOldVersion({}),
  "broken signature": () => withServer({ ...update, bytes: damaged }, {}, (server) => keepsOldVersion({ server })),
  "interrupted download": () => withServer(update, { cutAfter: Math.floor(update.bytes.length / 2) }, (server) => keepsOldVersion({ server })),
  "full disk": () => withServer(update, {}, (server) => keepsOldVersion({ server, env: { TEMP: fullDisk, TMP: fullDisk, TMPDIR: fullDisk } })),
  "unsaved project": async () => {
    const { promise: released, resolve: release } = Promise.withResolvers();
    await withServer(update, { until: released }, (server) => keepsOldVersion({
      server,
      prepare: async () => {
        if (!await callTool(binary, "command_run", { id: "comp.new", params: { name: COMPOSITION, width: 64, height: 36 } })) throw new Error("The project could not be changed.");
        release();
      },
      check: async () => {
        const project = await callTool(binary, "get_project", {});
        if (!project?.includes(COMPOSITION)) throw new Error("The unsaved work is gone.");
      },
    }));
  },
  "successful update": async () => {
    const { promise: released, resolve: release } = Promise.withResolvers();
    await withServer(update, { until: released }, async () => {
      startApp(binary);
      await until("the old version answers", () => callTool(binary, "get_project", {}));
      openMcpClient(binary);
      await sleep(2000);
      release();
      await replaced(binary);
      expectEqual(await installedVersion(binary), NEW_VERSION, "Version after the update");
      if (process.platform !== "win32") {
        stopApp();
        startApp(binary);
      }
      await until("the new version answers with the kept settings", () => callTool(binary, "get_project", {}).catch(() => null));
      stopApp();
    });
  },
  ...(process.platform === "linux" ? {} : { "double-click after the update": () => openProjectByDoubleClick(binary, UPDATER_IDENTIFIER) }),
};

for (const [name, run] of Object.entries(scenarios)) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (error) {
    console.error(`FEHL ${name}: ${error.message}\n${runningProcesses()}`);
    process.exitCode = 1;
    break;
  } finally {
    stopApp();
  }
}
