import { basename, extname, resolve } from "node:path";
import { copyFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { parseArgs } from "node:util";
import { inPage } from "./lib/page-probes.mjs";
import { centerOf, finishAction, finishScroll, installActionProbe, startAction } from "./lib/action-probes.mjs";
import { launchApp, stopApp } from "./lib/desktop-app.mjs";
import { buildLargeProject } from "./lib/large-project.mjs";
import { cpuBetween, memoryOf, processSnapshot, processTree } from "./lib/process-tree.mjs";

const { values } = parseArgs({ options: {
  app: { type: "string" }, port: { type: "string", default: "9236" }, suite: { type: "string", default: "startup,memory,welcome,idle,actions,switches" },
  runs: { type: "string", default: "5" }, cores: { type: "string" }, throttle: { type: "string", default: "1" }, repeats: { type: "string", default: "8" },
  project: { type: "string" }, media: { type: "string" }, idle: { type: "string", default: "60" }, switches: { type: "string", default: "30" }, out: { type: "string" },
} });
if (!values.app || !values.project || !extname(values.project)) throw new Error("--app <exe> und --project <Pfad.ecproj> angeben. Fehlt das Projekt, wird es dort angelegt.");
const app = resolve(values.app);
const project = resolve(values.project).replaceAll("\\", "/");
const editedCopy = project.replace(/(\.\w+)$/, "-messkopie$1");
const image = basename(app);
const SETTLE_MS = 4_000;
const ACTION_TIMEOUT_MS = 60_000;
const SCROLL_STEPS = 60;
const SCROLL_STEP_MS = 16;
const IDLE = `document.querySelector('.editor[aria-busy="false"]')`;
const DEMO_READY = `${IDLE} && document.querySelectorAll(".layer-name").length > 0`;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const median = (list) => { const known = list.filter((value) => value !== null).sort((a, b) => a - b); return known[Math.floor(known.length / 2)] ?? null; };
const share = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * part))];
const report = { app: image, at: new Date().toISOString(), cores: values.cores ?? "alle", throttle: Number(values.throttle), results: {} };
const launch = () => launchApp({ app, port: Number(values.port), cores: Number(values.cores) || 0 });

function tools(page) {
  const call = (command, params) => page.evaluate(`window.__TAURI_INTERNALS__.invoke("l8engine_call", ${JSON.stringify({ command, params })})`);
  const emit = (event, payload) => page.evaluate(`window.__TAURI_INTERNALS__.invoke("plugin:event|emit_to", ${JSON.stringify({ target: { kind: "Webview", label: "main" }, event, payload })})`);
  const click = async (selector, index) => {
    const at = await page.evaluate(inPage(centerOf, selector, index));
    if (!at || at.disabled) throw new Error(`Nicht bedienbar: ${selector} [${index ?? 0}]`);
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
  };
  const key = async (name, code, text, modifiers = 0) => {
    const base = { key: name, code, modifiers, windowsVirtualKeyCode: name.length === 1 ? name.toUpperCase().charCodeAt(0) : { Enter: 13, ArrowRight: 39 }[name] };
    await page.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...base });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  };
  const openProject = async (path) => {
    const started = performance.now();
    await page.evaluate(`document.querySelector(".editor-workspace")?.setAttribute("data-probe", "old")`);
    await emit("tauri://drag-drop", { paths: [path], position: { x: 10, y: 10 } });
    await page.until(`document.querySelector(".editor-workspace:not([data-probe])") && ${DEMO_READY}`, ACTION_TIMEOUT_MS);
    return performance.now() - started;
  };
  const demo = async () => {
    await page.evaluate(`[...document.querySelectorAll("button")].find((button) => ["Demo entdecken"].includes(button.textContent.trim())).click()`);
    await page.until(DEMO_READY);
  };
  return { call, emit, click, key, openProject, demo };
}

async function memory() {
  await pause(SETTLE_MS);
  return memoryOf(processTree(await processSnapshot(), image));
}

async function startup() {
  const runs = [];
  for (let index = 0; index < Number(values.runs); index++) {
    const { page, start } = await launch();
    runs.push(start);
    page.close();
    await stopApp(app);
    await pause(700);
  }
  const column = (key) => runs.map((run) => run[key]);
  return { runs, visibleMs: median(column("visibleMs")), readyMs: median(column("readyMs")), documentMs: median(column("documentMs")) };
}

async function memorySuite(page, ui) {
  const empty = await memory();
  await ui.demo();
  const demo = await memory();
  const loadMs = await ui.openProject(project);
  const large = await memory();
  return { empty, demo, large, loadMs: Math.round(loadMs) };
}

async function idleSuite() {
  const before = await processSnapshot();
  await pause(Number(values.idle) * 1000);
  return cpuBetween(before, await processSnapshot(), image);
}

async function actionSuite(page, ui) {
  await page.evaluate(inPage(installActionProbe));
  const measure = async (condition, act) => {
    const runs = [];
    for (let index = 0; index < Number(values.repeats); index++) {
      await page.until(IDLE);
      await page.evaluate(inPage(startAction));
      await act(index);
      const run = await page.evaluate(inPage(finishAction, typeof condition === "function" ? condition(index) : condition, ACTION_TIMEOUT_MS));
      if (run.error) return { error: run.error };
      runs.push(run);
      await pause(150);
    }
    return { medianMs: Math.round(median(runs.map((run) => run.ms))), maxMs: Math.round(Math.max(...runs.map((run) => run.ms))), longestTaskMs: Math.round(Math.max(...runs.map((run) => run.longest))) };
  };
  const scroll = async (selector, delta) => {
    const at = await page.evaluate(inPage(centerOf, selector, 0));
    await page.evaluate(inPage(startAction));
    for (let step = 0; step < SCROLL_STEPS; step++) {
      await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at.x, y: at.y + 30, deltaX: 0, deltaY: step < SCROLL_STEPS / 2 ? delta : -delta });
      await pause(SCROLL_STEP_MS);
    }
    const { gaps, longest } = await page.evaluate(inPage(finishScroll));
    return { p95GapMs: Math.round(share(gaps, 0.95)), maxGapMs: Math.round(Math.max(...gaps)), longestTaskMs: Math.round(longest) };
  };
  const undoOnce = () => ui.click('button[aria-label="Rückgängig"]');
  const row = (index) => `document.querySelectorAll(".layer-timeline-row")[${index}]`;
  const results = {};
  const record = async (name, work) => {
    try { results[name] = await work(); } catch (error) { results[name] = { error: error.message }; }
    if (process.env.DEBUG_PERF) console.error(name, JSON.stringify(results[name]));
  };
  await record("Auswahl", () => measure((index) => `${IDLE} && ${row(index % 2 + 1)}?.dataset.selected === "true"`, (index) => ui.click(".layer-timeline-row .layer-name", index % 2 + 1)));
  const field = '.property-panel input[type="number"]:not([readonly])';
  await record("Tippen", async () => { await ui.click(field); return measure("true", (index) => ui.key(String(index % 9 + 1), `Digit${index % 9 + 1}`, String(index % 9 + 1))); });
  await record("Wert übernehmen", async () => { await ui.click(field); return measure(IDLE, async (index) => { await ui.key(String(index % 9 + 1), `Digit${index % 9 + 1}`, String(index % 9 + 1)); await ui.key("Enter", "Enter", "\r"); }); });
  await record("Rückgängig", () => measure(IDLE, undoOnce));
  await record("Nächster Frame", () => measure(IDLE, () => ui.click('button[aria-label="Nächster Frame"]')));
  await record("Timeline zoomen", () => measure("true", (index) => ui.click(`button[aria-label="Timeline ${index % 2 ? "verkleinern" : "vergrößern"}"]`)));
  await record("Timeline scrollen", () => scroll(".layer-timeline-scroll", 120));
  await record("Panel wechseln", () => measure((index) => `document.querySelector('.library-panel [role="tab"][data-state="active"]').textContent.startsWith("${index % 2 ? "Medien" : "Effekte"}")`, (index) => ui.click('.library-panel [role="tab"]', index % 2 ? 0 : 1)));
  await record("Timeline-Ansicht wechseln", () => measure((index) => `document.querySelectorAll('.timeline-panel-tabs [role="tab"]')[${index % 2 ? 0 : 1}].dataset.state === "active"`, (index) => ui.click('.timeline-panel-tabs [role="tab"]', index % 2 ? 0 : 1)));
  await record("Speichern", async () => {
    const runs = [];
    for (let index = 0; index < 3; index++) {
      await ui.click('button[aria-label="Nächster Frame"]');
      await page.until(IDLE);
      const started = performance.now();
      await ui.emit("desktop:action", "file.save");
      await pause(20);
      await page.until(IDLE, ACTION_TIMEOUT_MS);
      runs.push(performance.now() - started);
    }
    return { medianMs: Math.round(median(runs)), maxMs: Math.round(Math.max(...runs)) };
  });
  return results;
}

async function switchSuite(page, ui) {
  const other = project.replace(/(\.\w+)$/, "-klein$1");
  if (!existsSync(other)) {
    await ui.call("file.openDemoProject", {});
    await ui.call("file.saveAs", { path: other });
    await page.reload(IDLE);
  }
  const heap = async () => {
    await page.send("HeapProfiler.collectGarbage");
    const { usedSize, backingStorageSize = 0, embedderHeapUsedSize = 0 } = await page.send("Runtime.getHeapUsage");
    const mb = (bytes) => Math.round(bytes / 2 ** 20);
    return { heapMb: mb(usedSize), buffersMb: mb(backingStorageSize), elementsMb: mb(embedderHeapUsedSize) };
  };
  const nodes = async () => (await page.send("Memory.getDOMCounters"));
  const samples = [];
  const loads = [];
  const total = Number(values.switches);
  for (let index = 0; index <= total; index++) {
    loads.push(Math.round(await ui.openProject(index % 2 ? other : project)));
    if (index === 2 || index === total || index === Math.round(total / 2 / 2) * 2) samples.push({ after: index, ...await heap(),...await nodes(), ...await memory() });
  }
  return { largeLoadMs: median(loads.filter((_, index) => index % 2 === 0)), smallLoadMs: median(loads.filter((_, index) => index % 2)), samples };
}

async function prepareProject() {
  if (existsSync(project)) return;
  const { page } = await launch();
  const media = values.media ? readdirSync(values.media).map((name) => resolve(values.media, name).replaceAll("\\", "/")) : [];
  try { await buildLargeProject(tools(page).call, { path: project, media }); }
  finally { page.close(); await stopApp(app); }
}

const wanted = values.suite.split(",");
const suites = { memory: memorySuite, welcome: idleSuite, idle: idleSuite, actions: actionSuite, switches: switchSuite };
await prepareProject();
if (wanted.includes("startup")) report.results.startup = await startup();
for (const name of wanted.filter((name) => name in suites)) {
  const { page } = await launch();
  const ui = tools(page);
  try {
    if (Number(values.throttle) > 1) await page.send("Emulation.setCPUThrottlingRate", { rate: Number(values.throttle) });
    if (name === "actions") copyFileSync(project, editedCopy);
    if (name === "actions" || name === "idle") await ui.openProject(name === "actions" ? editedCopy : project);
    if (name === "idle" || name === "welcome") await pause(SETTLE_MS);
    report.results[name] = await suites[name](page, ui);
  } catch (error) { report.results[name] = { error: error.message }; }
  page.close();
  await stopApp(app);
}
if (values.out) await Bun.write(values.out, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.results, null, 1));
rmSync(editedCopy, { force: true, maxRetries: 5 });
process.exit(0);
