import { parseArgs } from "node:util";
import { connectPage } from "./lib/cdp.mjs";
import { buildProject } from "./lib/pacing-projects.mjs";
import { summarizeGaps } from "./lib/pacing-metrics.mjs";

const { values } = parseArgs({ options: {
  port: { type: "string", default: "9231" }, seconds: { type: "string", default: "5" }, project: { type: "string", default: "demo" },
  mode: { type: "string", default: "move" }, clip: { type: "string" }, time: { type: "string", default: "2" }, screenshot: { type: "string" },
  layer: { type: "string" }, width: { type: "string", default: "1920" }, height: { type: "string", default: "1080" },
} });
const page = await connectPage(Number(values.port));
const call = (command, params) => page.evaluate(`window.__TAURI_INTERNALS__.invoke("l8engine_call", ${JSON.stringify({ command, params })})`);
const HANDLES = { scale: '[aria-label="Skalieren unten rechts"]', rotate: '[aria-label="Drehen"]' };
for (const project of values.project.split(",")) for (const mode of values.mode.split(",")) {
  await buildProject(call, { kind: project, fps: 30, clip: values.clip, width: Number(values.width), height: Number(values.height) });
  await call("time.set", { time: Number(values.time) });
  const viewer = (await call("l8.snapshot", {})).viewer.filter((layer) => layer.editable);
  const target = viewer.find((layer) => values.layer ? String(layer.id) === values.layer : layer.isText) ?? viewer[0];
  await call("layer.select", { layers: [target.id] });
  await page.send("Page.reload");
  await page.until(`document.querySelector('${HANDLES.scale}') !== null && document.querySelector(".canvas-viewport")?.getAttribute("aria-busy") === "false"`, 60_000);
  const before = await call("l8.snapshot", {});
  const comp = before.comp;
  const point = await page.evaluate(`(() => {
    const stage = document.querySelector(".canvas-stage").getBoundingClientRect();
    const handle = ${JSON.stringify(mode)} === "move" ? null : document.querySelector(${JSON.stringify(HANDLES[mode] ?? "")})?.getBoundingClientRect();
    if (handle) return [handle.x + handle.width / 2, handle.y + handle.height / 2];
    const quad = ${JSON.stringify(target.quad)};
    return [0, 1].map((axis) => stage[axis ? "y" : "x"] + quad.reduce((sum, corner) => sum + corner[axis], 0) / 4 * stage.width / ${comp.width});
  })()`);
  await page.evaluate(`(() => {
    const log = window.__drag = { draws: [], ticks: [] };
    if (!window.__dragPatched) {
      window.__dragPatched = true;
      for (const [proto, name] of [[CanvasRenderingContext2D.prototype, "putImageData"], [WebGL2RenderingContext.prototype, "drawArrays"]]) {
        const original = proto[name];
        proto[name] = function (...args) {
          const result = original.apply(this, args);
          if (this.canvas.closest?.(".canvas-stage")) { const now = performance.now(); if (now - (window.__drag.draws.at(-1) ?? -9) > 1) window.__drag.draws.push(now); }
          return result;
        };
      }
      const tick = (now) => { window.__drag.ticks.push(now); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }
  })()`);
  const mouse = (type, x, y) => page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  await mouse("mousePressed", ...point);
  const started = performance.now();
  let turn = 0;
  while (performance.now() - started < Number(values.seconds) * 1000) {
    turn += 0.05;
    await mouse("mouseMoved", point[0] + Math.sin(turn) * 90, point[1] + Math.sin(turn * 1.7) * 50);
  }
  if (values.screenshot) await page.screenshot(values.screenshot);
  await mouse("mouseMoved", point[0] + 40, point[1] + 20);
  const log = await page.evaluate("window.__drag");
  await mouse("mouseReleased", point[0] + 40, point[1] + 20);
  await page.until('document.querySelector(".canvas-viewport")?.getAttribute("aria-busy") === "false"', 30_000);
  const after = await call("l8.snapshot", {});
  const moved = after.viewer.find((layer) => layer.id === target.id);
  await call("edit.undo", {});
  const undone = (await call("l8.snapshot", {})).viewer.find((layer) => layer.id === target.id);
  console.log(JSON.stringify({ project, mode, layer: target.id, images: summarizeGaps(log.draws), refresh: summarizeGaps(log.ticks),
    changed: JSON.stringify(moved.quad) !== JSON.stringify(target.quad), oneUndoStep: JSON.stringify(undone.quad) === JSON.stringify(target.quad) }));
}
page.close();
process.exit(0);
