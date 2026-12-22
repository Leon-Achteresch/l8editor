import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { connectPage } from "./lib/cdp.mjs";
import { buildProject } from "./lib/pacing-projects.mjs";
import { summarizePacing } from "./lib/pacing-metrics.mjs";

const { values } = parseArgs({ options: {
  app: { type: "string" }, port: { type: "string", default: "9231" }, seconds: { type: "string", default: "10" },
  fps: { type: "string", default: "24,29.97,30,60" }, project: { type: "string", default: "demo" }, clip: { type: "string" },
  resolution: { type: "string", default: "full" }, width: { type: "string", default: "1920" }, height: { type: "string", default: "1080" },
  duration: { type: "string", default: "10" }, out: { type: "string" }, screenshot: { type: "string" }, wait: { type: "string", default: "240" },
} });
const child = values.app ? spawn(values.app, [], { stdio: "ignore", env: { ...process.env,
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${values.port}` } }) : null;
const page = await connectPage(Number(values.port));
const call = (command, params) => page.evaluate(`window.__TAURI_INTERNALS__.invoke("l8engine_call", ${JSON.stringify({ command, params })})`);
await page.until('location.protocol.startsWith("http") && document.readyState === "complete" && Boolean(window.__TAURI_INTERNALS__?.invoke)', 90_000);
const PLAY = '[aria-label="Vorschau wiedergeben"]';
const results = [];
try {
  for (const project of values.project.split(",")) for (const fps of values.fps.split(",").map(Number)) {
    await buildProject(call, { kind: project, fps, seconds: Number(values.duration), width: Number(values.width), height: Number(values.height), clip: values.clip });
    await call("playback.settings.set", { shortcut: "spacebar", loop: true, resolution: values.resolution, range: "entireDuration", playFrom: "rangeStart" });
    await call("edit.purge", { what: "all" });
    await page.send("Page.reload");
    await page.until(`document.querySelector('${PLAY}:not(:disabled)') !== null`, 60_000);
    await page.evaluate(`(() => {
      const log = window.__pacing = { draws: [], ticks: [], pressed: 0 };
      const note = (canvas) => { if (canvas.classList.contains("playback-canvas")) log.draws.push([performance.now(), Number(canvas.dataset.frame ?? -1)]); };
      for (const [proto, name] of [[CanvasRenderingContext2D.prototype, "putImageData"], [WebGL2RenderingContext.prototype, "drawArrays"]]) {
        const original = proto[name];
        proto[name] = function (...args) { const result = original.apply(this, args); note(this.canvas); return result; };
      }
      const tick = (now) => { log.ticks.push(now); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      log.pressed = performance.now();
      document.querySelector('${PLAY}').click();
    })()`);
    const started = Date.now();
    await page.until("window.__pacing.draws.length > 1", Number(values.wait) * 1000);
    await new Promise((resolve) => setTimeout(resolve, Number(values.seconds) * 1000));
    if (values.screenshot) await page.screenshot(values.screenshot);
    const log = await page.evaluate("window.__pacing");
    const canvas = await page.evaluate(`(() => { const c = document.querySelector(".playback-canvas"); return [c?.width, c?.height, c?.clientWidth, c?.clientHeight, devicePixelRatio]; })()`);
    const result = { project, fps, canvas, startupMs: Math.round(log.draws[0][0] - log.pressed), waitedMs: Date.now() - started, ...summarizePacing(log, fps) };
    results.push(result);
    console.log(JSON.stringify(result));
    await page.evaluate(`document.querySelector('[aria-label="Vorschau anhalten"]')?.click()`);
  }
} finally {
  if (values.out) await Bun.write(values.out, `${JSON.stringify(results, null, 2)}\n`);
  page.close();
  child?.kill();
}
