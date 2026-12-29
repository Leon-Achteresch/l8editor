import { spawn } from "node:child_process";
import { basename } from "node:path";
import { connectPage } from "./cdp.mjs";
import { processSnapshot, processTree } from "./process-tree.mjs";

const EDITOR_READY = `(async () => {
  const ready = () => document.querySelector('.editor[aria-busy="false"]') && document.querySelector(".welcome-actions button:not(:disabled), .layer-timeline");
  while (!ready()) await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => { const channel = new MessageChannel(); channel.port1.onmessage = resolve; channel.port2.postMessage(null); });
  const readyAt = performance.timeOrigin + performance.now();
  const firstPaint = () => performance.getEntriesByName("first-contentful-paint")[0];
  for (const deadline = performance.now() + 2000; !firstPaint() && performance.now() < deadline;) await new Promise((resolve) => setTimeout(resolve, 20));
  const paint = firstPaint();
  return { readyAt, documentAt: performance.timeOrigin, paintedAt: paint ? performance.timeOrigin + paint.startTime : null,
    memory: performance.memory?.usedJSHeapSize, scripts: performance.getEntriesByType("resource").filter((entry) => entry.initiatorType === "script" || entry.name.endsWith(".js")).length };
})()`;

const CONNECT_RETRY_MS = 15;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const SHUTDOWN_POLL_MS = 50;
const NAVIGATED = /context was destroyed|Cannot find context|Inspected target navigated/;

function isRunning(pid) {
  try { return process.kill(pid, 0); } catch { return false; }
}

async function editorStart(page) {
  for (;;) {
    try { return await page.evaluate(EDITOR_READY); }
    catch (error) { if (!NAVIGATED.test(error.message)) throw error; }
  }
}

export async function launchApp({ app, port, cores }) {
  const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` };
  const mask = cores ? (2 ** cores - 1).toString(16) : null;
  const spawnedAt = Date.now();
  if (mask) spawn("cmd.exe", ["/c", `start "" /affinity ${mask} "${app.replaceAll("/", "\\")}"`], { stdio: "ignore", env, windowsVerbatimArguments: true });
  else spawn(app, [], { stdio: "ignore", env, detached: true }).unref();
  const page = await connectPage(port, CONNECT_RETRY_MS);
  const start = await editorStart(page);
  const since = (value) => value === null ? null : Math.round(value - spawnedAt);
  return { page, start: { documentMs: since(start.documentAt), visibleMs: since(start.paintedAt), readyMs: since(start.readyAt), scripts: start.scripts } };
}

export async function stopApp(app) {
  const tree = processTree(await processSnapshot(), basename(app));
  const root = tree.find((entry) => entry.name === basename(app));
  if (root) await new Promise((resolve) => spawn("taskkill.exe", ["/F", "/T", "/PID", String(root.pid)], { stdio: "ignore" }).on("exit", resolve));
  const deadline = Date.now() + SHUTDOWN_TIMEOUT_MS;
  while (tree.some((entry) => isRunning(entry.pid)) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, SHUTDOWN_POLL_MS));
}
