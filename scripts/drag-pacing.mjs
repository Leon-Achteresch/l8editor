import { parseArgs } from "node:util";
import { connectPage } from "./lib/cdp.mjs";
import { compareWithEarlier, DRAG_COMPARISON, exitCode, judgeDrag, quadDistance, summarizeDrag } from "./lib/pacing-metrics.mjs";
import { buildProject } from "./lib/pacing-projects.mjs";
import { describeDrag } from "./lib/pacing-report.mjs";
import { inPage, installDrawProbe, READ_PROBE, resetDrawProbe } from "./lib/page-probes.mjs";

const { values } = parseArgs({ options: {
  port: { type: "string", default: "9231" }, seconds: { type: "string", default: "5" }, project: { type: "string", default: "demo" },
  mode: { type: "string", default: "move,scale,rotate" }, clip: { type: "string" }, time: { type: "string", default: "2" }, fps: { type: "string", default: "30" },
  layer: { type: "string" }, width: { type: "string", default: "1920" }, height: { type: "string", default: "1080" },
  p95: { type: "string", default: "17" }, out: { type: "string" }, compare: { type: "string" }, screenshot: { type: "string" },
} });
const budget = { p95: Number(values.p95) };
const earlier = values.compare ? await Bun.file(values.compare).json() : [];
const HANDLES = { move: null, scale: '[aria-label="Skalieren unten rechts"]', rotate: '[aria-label="Drehen"]' };
const IDLE = 'document.querySelector(".canvas-viewport")?.getAttribute("aria-busy") === "false"';
const IDLE_MS = 500;
const COMMIT_TIMEOUT_MS = 5_000;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const page = await connectPage(Number(values.port));
const call = (command, params) => page.evaluate(`window.__TAURI_INTERNALS__.invoke("l8engine_call", ${JSON.stringify({ command, params })})`);
const quadOf = async (id) => (await call("l8.snapshot", {})).viewer.find((layer) => layer.id === id)?.quad;
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

const gripPoint = (handle, quad, width) => page.evaluate(`(() => {
  const handle = ${handle ? `document.querySelector(${JSON.stringify(handle)})?.getBoundingClientRect()` : "null"};
  if (handle) return [handle.x + handle.width / 2, handle.y + handle.height / 2];
  const stage = document.querySelector(".canvas-stage").getBoundingClientRect();
  return [0, 1].map((axis) => stage[axis ? "y" : "x"] + ${JSON.stringify(quad)}.reduce((sum, corner) => sum + corner[axis], 0) / 4 * stage.width / ${width});
})()`);

async function shownQuad() {
  const points = await page.evaluate(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.querySelector(".canvas-selection polygon")?.getAttribute("points") ?? ""))))`);
  return points.split(" ").map((point) => point.split(",").map(Number));
}

async function committedQuad(id, before) {
  const deadline = Date.now() + COMMIT_TIMEOUT_MS;
  let quad = await quadOf(id);
  while (same(quad, before) && Date.now() < deadline) {
    await pause(50);
    quad = await quadOf(id);
  }
  await page.until(IDLE);
  return quad;
}

async function drag(project, mode) {
  const comp = await buildProject(call, { kind: project, fps: Number(values.fps), clip: values.clip, width: Number(values.width), height: Number(values.height) });
  await call("time.set", { time: Number(values.time) });
  const viewer = (await call("l8.snapshot", {})).viewer.filter((layer) => layer.editable);
  const target = viewer.find((layer) => values.layer ? String(layer.id) === values.layer : layer.isText) ?? viewer[0];
  await call("layer.select", { layers: [target.id] });
  await page.reload(`document.querySelector('${HANDLES.scale}') !== null && ${IDLE}`);
  await page.evaluate(inPage(installDrawProbe, ".canvas-stage canvas"));
  await page.evaluate(inPage(resetDrawProbe));
  const point = await gripPoint(HANDLES[mode], target.quad, comp.width);
  await pause(IDLE_MS);

  const mouse = (type, x, y) => page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await page.evaluate("window.__drawProbe.pressed = performance.now()");
  await mouse("mousePressed", ...point);
  const started = performance.now();
  for (let turn = 0.05; performance.now() - started < Number(values.seconds) * 1000; turn += 0.05) {
    await mouse("mouseMoved", point[0] + Math.sin(turn) * 90, point[1] + Math.sin(turn * 1.7) * 50);
  }
  const log = await page.evaluate(READ_PROBE);
  if (values.screenshot) await page.screenshot(values.screenshot);
  const end = [point[0] + 40, point[1] + 20];
  await mouse("mouseMoved", ...end);
  const shown = await shownQuad();
  await mouse("mouseReleased", ...end);
  const committed = await committedQuad(target.id, target.quad);
  await call("edit.undo", {});
  return { fps: comp.frameRate, layer: target.id, timerMs: log.timerMs, ...summarizeDrag(log), changed: !same(committed, target.quad),
    endDistance: quadDistance(shown, committed), oneUndoStep: same(await quadOf(target.id), target.quad) };
}

const results = [];
try {
  for (const project of values.project.split(",")) for (const mode of values.mode.split(",")) {
    const result = { project, mode, ...await drag(project, mode).catch((error) => ({ error: error.message })) };
    const changes = compareWithEarlier(result, earlier, DRAG_COMPARISON);
    const verdict = judgeDrag(result, budget, changes);
    results.push({ ...result, ...verdict });
    console.log(describeDrag(result, verdict, changes));
  }
} finally {
  if (values.out) await Bun.write(values.out, `${JSON.stringify(results, null, 2)}\n`);
  page.close();
}
process.exit(exitCode(results));
