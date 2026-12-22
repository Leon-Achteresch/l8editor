// Disposable native session, production React UI and real binary IPC/canvas pixels.
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { AppProviders } from "../src/providers/app-providers";
import { MotionProvider } from "../src/providers/motion-provider";
import { Editor } from "../src/editor/Editor";
import { AppShell } from "../src/features/shell/app-shell";
import { engineCall } from "../src/editor/lib/engine";
import "../src/App.css";

const paint = () => new Promise(requestAnimationFrame);
const parameters = new URLSearchParams(location.search);
const inputs = new Map();
const submissions = [];
let requests = 0;
let recording = false;
let sampleInputs = 0;
let capture = null;
window.addEventListener("scrub-benchmark-request", () => requests++);
window.addEventListener("scrub-benchmark-present", ({ detail: { time, canvas } }) => {
  if (!recording) return;
  const at = performance.now();
  submissions.push({ time, at, latencyMs: at - inputs.get(time) });
  if (capture?.time === time) capture.pixels = pixelsOf(canvas);
});
function pixelsOf(source) {
  const copy = document.createElement("canvas");
  copy.width = source.naturalWidth ?? source.width;
  copy.height = source.naturalHeight ?? source.height;
  const context = copy.getContext("2d");
  context.drawImage(source, 0, 0);
  return context.getImageData(0, 0, copy.width, copy.height).data;
}
async function until(check) {
  const started = performance.now();
  while (!check()) {
    if (performance.now() - started > 15000) throw new Error("Scrubbing timed out");
    const error = document.querySelector(".editor-error");
    if (error) throw new Error(error.textContent);
    await paint();
  }
}
const idle = () => until(() => document.querySelector('.editor[aria-busy="false"]'));
const slider = () => document.querySelector('input[aria-label="Zeitposition"]');
function seek(time) {
  const field = slider();
  if (!field || field.disabled) throw new Error(`Scrubber disabled while dragging (inputs=${sampleInputs}, busy=${document.querySelector(".editor")?.getAttribute("aria-busy")})`);
  inputs.set(time, performance.now());
  sampleInputs++;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, String(time));
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
function release() { slider().dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 })); }
async function checkPixels(time) {
  const image = new Image();
  image.src = (await engineCall("l8.frame", { time })).src;
  await image.decode();
  const expected = pixelsOf(image);
  const actual = capture?.pixels ?? pixelsOf(document.querySelector(".canvas-stage canvas.composition-frame"));
  if (actual.length !== expected.length || !actual.every((value, index) => value === expected[index])) throw new Error(`Pixel mismatch at ${time}`);
}
try {
  document.documentElement.classList.add("dark");
  await engineCall("file.openDemoProject");
  await engineCall("comp.settings", { frameRate: 30 });
  createRoot(document.getElementById("root")).render(createElement(MotionProvider, null,
    createElement(AppProviders, { queryClient: new QueryClient() }, createElement(AppShell, null, createElement(Editor)))));
  await idle();
  await until(() => slider() && !slider().disabled);
  await paint(); await idle();
  if (parameters.has("manual")) { await invoke("benchmark_progress", { result: { manualReady: true } }); await new Promise(() => {}); }
  const results = [];
  for (const view of ["layers", "tracks"]) {
    if (view === "tracks") {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent.includes("Spuren"));
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
      tab.click();
      await paint(); await until(() => document.querySelector(".track-timeline .layer-timeline-ruler"));
    }
    const before = await engineCall("project.summary");
    submissions.length = 0; inputs.clear(); requests = 0; sampleInputs = 0; recording = true;
    const started = performance.now();
    // Hold the gesture open throughout 240 display callbacks, with reversals and jumps.
    for (let index = 0; index < 240; index++) {
      const frame = index < 120 ? index : 239 - index;
      seek(frame / 30);
      await paint();
    }
    const during = await engineCall("project.summary");
    if (JSON.stringify(during) !== JSON.stringify(before)) throw new Error("Scrubbing mutated editor state before release");
    for (const time of [.4, 4.8]) {
      capture = { time, pixels: null };
      seek(time);
      await until(() => capture.pixels && submissions.at(-1)?.time === time);
      await checkPixels(time);
    }
    capture = null;
    // Stress coalescing: a burst must not produce 100 obsolete native requests.
    const requestStart = requests;
    for (let index = 0; index < 100; index++) seek(index / 30);
    await until(() => submissions.at(-1)?.time === 99 / 30);
    const burstRequests = requests - requestStart;
    if (burstRequests > 2) throw new Error(`Burst produced ${burstRequests} render requests`);
    const latency = submissions.map((sample) => sample.latencyMs).sort((a, b) => a - b);
    const gaps = submissions.slice(1, 240).map((sample, index) => sample.at - submissions[index].at).sort((a, b) => a - b);
    const finalTime = 99 / 30;
    const commitStarted = performance.now();
    release(); await paint(); await idle();
    const commitMs = performance.now() - commitStarted;
    await checkPixels(finalTime);
    const after = await engineCall("project.summary");
    if (Math.abs(after.time - finalTime) > .00001) throw new Error("Final time not committed");
    const result = { view, inputEvents: sampleInputs, presentedFrames: submissions.length, nativeRequests: requests,
      durationMs: performance.now() - started, latencyMedianMs: latency[Math.floor(latency.length / 2)],
      latencyP95Ms: latency[Math.floor(latency.length * .95)], latencyMaxMs: latency.at(-1),
      submissionGapMedianMs: gaps[Math.floor(gaps.length / 2)], submissionGapP95Ms: gaps[Math.floor(gaps.length * .95)],
      burstRequests, commitMs, pixelMatch: true, editorUnchangedDuringDrag: true, finalTime: after.time };
    results.push(result);
    await invoke("benchmark_progress", { result });
    recording = false;
    // Restore only time for the next view, using the real editor control.
    seek(0); release(); await paint(); await idle();
  }
  const result = { platform: navigator.platform, userAgent: navigator.userAgent,
    scope: "production Editor/AppShell/React, real native renderer, binary IPC and canvas submissions; synthetic input events; not physical scanout",
    resolution: "960 × 540 preview of 1920 × 1080 animated demo", results,
    budgetPassed: results.every((entry) => entry.presentedFrames >= 120 && entry.latencyP95Ms <= 50 && entry.burstRequests <= 2) };
  if (parameters.has("inspect")) {
    await invoke("benchmark_progress", { result });
    document.title = "L8 Scrubbing Verification";
  } else await invoke("benchmark_result", { result });
} catch (error) {
  await invoke("benchmark_result", { result: { error: String(error), stack: error.stack } });
}
