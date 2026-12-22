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
let presenting = null;
let recording = false;
let sampleInputs = 0;
const commands = [];
window.addEventListener("scrub-benchmark-command", (event) => commands.push(event.detail));
window.addEventListener("scrub-benchmark-request", () => requests++);
window.addEventListener("scrub-benchmark-present", (event) => { presenting = event.detail.time; });
const original = CanvasRenderingContext2D.prototype.putImageData;
CanvasRenderingContext2D.prototype.putImageData = function (...args) {
  original.apply(this, args);
  if (recording && this.canvas.classList.contains("playback-canvas") && presenting !== null) {
    const input = inputs.get(presenting);
    submissions.push({ time: presenting, at: performance.now(), latencyMs: performance.now() - input });
    presenting = null;
  }
};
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
  if (!field || field.disabled) throw new Error(`Scrubber disabled while dragging (inputs=${sampleInputs}, busy=${document.querySelector(".editor")?.getAttribute("aria-busy")}, commands=${JSON.stringify(commands)})`);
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
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const expected = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const displayed = document.querySelector(".canvas-stage canvas.playback-canvas:not([hidden])") ?? document.querySelector(".canvas-stage canvas.composition-frame");
  const actual = displayed.getContext("2d").getImageData(0, 0, displayed.width, displayed.height).data;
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
      seek(time);
      await until(() => submissions.at(-1)?.time === time);
      await checkPixels(time);
    }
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
