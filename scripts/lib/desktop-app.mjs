import { spawn } from "node:child_process";
import { basename } from "node:path";
import { connectPage } from "./cdp.mjs";
import { processSnapshot, processTree } from "./process-tree.mjs";

const EDITOR_READY = `(async () => {
  const ready = () => document.querySelector('.editor[aria-busy="false"]') && document.querySelector(".welcome-actions button:not(:disabled), .layer-timeline");
  while (!ready()) await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => { const channel = new MessageChannel(); channel.port1.onmessage = resolve; channel.port2.postMessage(null); });
  const paint = performance.getEntriesByName("first-contentful-paint")[0];
  return { readyAt: performance.timeOrigin + performance.now(), documentAt: performance.timeOrigin, paintedAt: paint ? performance.timeOrigin + paint.startTime : null,
    memory: performance.memory?.usedJSHeapSize, scripts: performance.getEntriesByType("resource").filter((entry) => entry.initiatorType === "script" || entry.name.endsWith(".js")).length };
})()`;

export async function launchApp({ app, port, cores }) {
  const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` };
  const mask = cores ? (2 ** cores - 1).toString(16) : null;
  const spawnedAt = Date.now();
  if (mask) spawn("cmd.exe", ["/c", "start", "l8editor", "/affinity", mask, app.replaceAll("/", "\\")], { stdio: "ignore", env });
  else spawn(app, [], { stdio: "ignore", env, detached: true }).unref();
  const page = await connectPage(port);
  const start = await page.evaluate(EDITOR_READY);
  const since = (value) => value === null ? null : Math.round(value - spawnedAt);
  return { page, start: { documentMs: since(start.documentAt), visibleMs: since(start.paintedAt), readyMs: since(start.readyAt), scripts: start.scripts } };
}

export async function stopApp(app) {
  const tree = processTree(await processSnapshot(), basename(app));
  const root = tree.find((entry) => entry.name === basename(app));
  if (root) await new Promise((resolve) => spawn("taskkill.exe", ["/F", "/T", "/PID", String(root.pid)], { stdio: "ignore" }).on("exit", resolve));
}
