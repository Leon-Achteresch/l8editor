import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { connectPage } from "./lib/cdp.mjs";
import { compareWithEarlier, exitCode, judgePacing, PACING_COMPARISON, summarizePacing } from "./lib/pacing-metrics.mjs";
import { buildProject } from "./lib/pacing-projects.mjs";
import { describePacing } from "./lib/pacing-report.mjs";
import { comparePixels, inPage, installDrawProbe, pressPlay, READ_PROBE, resetDrawProbe, watchPlayback } from "./lib/page-probes.mjs";

const { values } = parseArgs({ options: {
  app: { type: "string" }, port: { type: "string", default: "9231" }, seconds: { type: "string", default: "5" },
  fps: { type: "string", default: "24,29.97,30,60" }, project: { type: "string", default: "demo" }, clip: { type: "string" },
  resolution: { type: "string", default: "full" }, width: { type: "string", default: "1920" }, height: { type: "string", default: "1080" },
  duration: { type: "string", default: "10" }, out: { type: "string" }, compare: { type: "string" }, screenshot: { type: "string" }, wait: { type: "string", default: "240" },
  "on-time": { type: "string", default: "99" }, hangs: { type: "string", default: "0" }, restart: { type: "string", default: "Infinity" }, pixels: { type: "string", default: "0" },
} });
const budget = { onTime: Number(values["on-time"]), hangs: Number(values.hangs), restartMs: Number(values.restart), pixels: Number(values.pixels) };
const earlier = values.compare ? await Bun.file(values.compare).json() : [];
const waitMs = Number(values.wait) * 1000;
const PLAY = '[aria-label="Vorschau wiedergeben"]:not(:disabled)';
const PAUSE = '[aria-label="Vorschau anhalten"]';
const IDLE_MS = 500;
const LOOP_LEAD_SECONDS = 3;
const ROUNDING = 0.01;
const SHORTCUT = "spacebar";
const FAILED = "window.__drawProbe.error !== null";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const child = values.app ? spawn(values.app, [], { stdio: "ignore", env: { ...process.env,
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${values.port}` } }) : null;
const page = await connectPage(Number(values.port));
const call = (command, params) => page.evaluate(`window.__TAURI_INTERNALS__.invoke("l8engine_call", ${JSON.stringify({ command, params })})`);
const canPlay = `document.querySelector('${PLAY}')`;

async function play(phase, comp) {
  await page.evaluate(inPage(resetDrawProbe));
  await pause(IDLE_MS);
  await page.evaluate(inPage(pressPlay, PLAY));
  await page.until(`window.__drawProbe.draws.length > 1 || ${FAILED}`, waitMs);
  await pause(Number(values.seconds) * 1000);
  let log = await page.evaluate(READ_PROBE);
  const canvas = await page.evaluate(`(() => { const c = document.querySelector(".playback-canvas"); return [c.width, c.height, c.clientWidth, c.clientHeight, devicePixelRatio]; })()`);
  if (log.error) return { error: log.error };
  const pacing = summarizePacing({ ...log, frames: Math.floor(comp.duration * comp.frameRate + ROUNDING) }, comp.frameRate);
  if (phase === "fresh") {
    await page.until(`window.__drawProbe.preparedAt !== null || window.__drawProbe.truncated || ${FAILED}`, waitMs);
    log = await page.evaluate(READ_PROBE);
    if (log.error) return { error: log.error };
  }
  return { canvas, startupMs: Math.round(log.draws[0][0] - log.pressed), preparedMs: phase === "fresh" && log.preparedAt !== null ? Math.round(log.preparedAt - log.pressed) : null,
    truncated: log.truncated, stalls: log.stalls, hidden: log.hidden, ...pacing };
}

async function stop() {
  await page.evaluate(`document.querySelector('${PAUSE}')?.click()`);
  await page.until(canPlay);
}

async function prepare(project, fps) {
  const comp = await buildProject(call, { kind: project, fps, seconds: Number(values.duration), width: Number(values.width), height: Number(values.height), clip: values.clip });
  await call("playback.settings.set", { shortcut: SHORTCUT, loop: true, resolution: values.resolution, range: "entireDuration", playFrom: "currentTime", frameRate: "auto", skip: 0 });
  await call("edit.purge", { what: "all" });
  await call("time.set", { time: 0 });
  await page.reload(canPlay);
  await page.evaluate(inPage(installDrawProbe, ".playback-canvas"));
  await page.evaluate(inPage(watchPlayback, comp.duration * comp.frameRate));
  return comp;
}

const results = [];
function record(result) {
  const changes = compareWithEarlier(result, earlier, PACING_COMPARISON);
  const verdict = judgePacing(result, budget, changes);
  results.push({ ...result, ...verdict });
  console.log(describePacing(result, verdict, changes));
}

async function measure(project, fps, checkPixels) {
  let phase = "fresh";
  try {
    const comp = await prepare(project, fps);
    record({ project, fps, phase, ...await play(phase, comp) });
    if (values.screenshot) await page.screenshot(values.screenshot);
    await stop();
    phase = "cached";
    await call("time.set", { time: Math.max(0, comp.duration - LOOP_LEAD_SECONDS) });
    const cached = await play(phase, comp);
    record({ project, fps, phase, ...cached, ...checkPixels && !cached.error ? { pixels: await page.evaluate(inPage(comparePixels, comp.frameRate)) } : {} });
    await stop();
  } catch (error) { record({ project, fps, phase, error: error.message }); }
}

let restoreSettings = async () => {};
try {
  await page.until('location.protocol.startsWith("http") && document.readyState === "complete" && Boolean(window.__TAURI_INTERNALS__?.invoke)', 90_000);
  const { loop, resolution, range, playFrom, frameRate, skip } = await call("playback.settings.get", { shortcut: SHORTCUT });
  restoreSettings = () => call("playback.settings.set", { shortcut: SHORTCUT, loop, resolution, range, playFrom, frameRate, skip });
  for (const project of values.project.split(",")) {
    for (const [index, fps] of values.fps.split(",").map(Number).entries()) await measure(project, fps, index === 0);
  }
} finally {
  if (values.out) await Bun.write(values.out, `${JSON.stringify(results, null, 2)}\n`);
  await restoreSettings().catch((error) => console.error(`Vorschaueinstellungen wurden nicht zurückgesetzt: ${error.message}`));
  page.close();
  child?.kill();
}
process.exit(exitCode(results));
