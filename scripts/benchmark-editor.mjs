// Disposable native session, production React, real editor components and image decoding.
import { createElement, Profiler } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { AppProviders } from "../src/providers/app-providers";
import { MotionProvider } from "../src/providers/motion-provider";
import { Editor } from "../src/editor/editor";
import { AppShell } from "../src/features/shell/app-shell";
import "../src/App.css";

const paint = () => new Promise((resolve) => requestAnimationFrame(resolve));
const renders = [];
const calls = [];
const parameters = new URLSearchParams(location.search);
document.documentElement.classList.toggle("dark", parameters.has("dark"));
window.addEventListener("editor-benchmark-ipc", (event) => calls.push(event.detail));
async function until(check) {
  const started = performance.now();
  while (!check()) {
    if (performance.now() - started > 15_000) throw new Error("Editor timed out");
    await paint();
  }
}
async function ready() {
  const started = performance.now();
  // React flushes the click's busy state in a microtask. Observe its completion
  // directly: polling on rAF would add up to a whole display frame to each sample.
  await Promise.resolve();
  if (!document.querySelector('.editor[aria-busy="false"]')) await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { observer.disconnect(); reject(new Error("Editor timed out")); }, 15_000);
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.editor[aria-busy="false"]')) return;
      observer.disconnect();
      clearTimeout(timeout);
      resolve();
    });
    observer.observe(document.getElementById("root"), { attributes: true, subtree: true, attributeFilter: ["aria-busy"] });
  });
  const error = document.querySelector(".editor-error");
  if (error) throw new Error(error.textContent);
  const image = document.querySelector(".canvas-stage img");
  const updated = performance.now();
  if (image) await image.decode();
  const decoded = performance.now();
  await paint();
  return { updateMs: updated - started, decodeMs: decoded - updated, paintMs: performance.now() - decoded };
}
function click(selector) {
  const target = document.querySelector(selector);
  if (!target || target.disabled) throw new Error(`Unavailable control: ${selector}`);
  target.click();
}
try {
  if (parameters.has("noHasDisabled")) {
    const prune = (sheet) => {
      for (let index = sheet.cssRules.length - 1; index >= 0; index--) {
        const rule = sheet.cssRules[index];
        if (rule.selectorText?.includes(":has(") && rule.selectorText.includes(":disabled")) sheet.deleteRule(index);
        else if (rule.cssRules) prune(rule);
      }
    };
    for (const sheet of document.styleSheets) prune(sheet);
  }
  createRoot(document.getElementById("root")).render(createElement(MotionProvider, null,
    createElement(AppProviders, { queryClient: new QueryClient() }, createElement(Profiler, {
      id: "editor", onRender: (_id, phase, ms) => renders.push({ phase, ms }),
    }, createElement(AppShell, null, createElement(Editor))))));
  await until(() => document.querySelector('.editor-status') && document.querySelector('.editor[aria-busy="false"]'));
  const demo = [...document.querySelectorAll("button")].find((button) => button.textContent === "Demo öffnen");
  if (!demo || demo.disabled) throw new Error("Demo action unavailable");
  const coldStart = performance.now();
  demo.click();
  await ready();
  const demoOpenMs = performance.now() - coldStart;
  await until(() => document.querySelectorAll(".layer-name").length >= 2);
  const results = [];
  for (const interaction of ["selection", "nextFrame", "layerTiming", "undo"]) {
    const samples = [];
    const phases = [];
    const renderStart = renders.length;
    const callStart = calls.length;
    for (let index = 0; index < 12; index++) {
      const started = performance.now();
      if (interaction === "selection") click(`.layer-timeline-row:nth-child(${index % 2 + 1}) .layer-name`);
      if (interaction === "nextFrame") {
        const target = [...document.querySelectorAll(".transport button")].find((button) => button.textContent === "Weiter");
        if (!target || target.disabled) throw new Error("Frame action unavailable");
        target.click();
      }
      if (interaction === "layerTiming") {
        document.querySelector(".layer-duration-bar").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      }
      if (interaction === "undo") click('button[aria-label="Rückgängig"]');
      phases.push(await ready());
      samples.push(performance.now() - started);
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const result = { interaction, samples, phases, ...(renders.length ? { renders: renders.slice(renderStart), calls: calls.slice(callStart) } : {}),
      medianMs: sorted[Math.floor(sorted.length / 2)], maxMs: sorted.at(-1) };
    results.push(result);
    await invoke("benchmark_progress", { result });
  }
  const budgetMs = 100;
  const result = { platform: navigator.platform, userAgent: navigator.userAgent, demoOpenMs,
    baselineRef: __L8_BENCHMARK_BASELINE__, theme: parameters.has("dark") ? "dark" : "light",
    profiling: renders.length > 0, experiments: { noHasDisabled: parameters.has("noHasDisabled") },
    budgetMs, budgetMetric: "inputToNextPaintIncludingImageDecode", budgetPassed: results.every((entry) => entry.maxMs <= budgetMs), results };
  if (parameters.has("inspect")) {
    await invoke("benchmark_progress", { result });
    document.title = "L8 Editor Performance Verification";
  } else await invoke("benchmark_result", { result });
} catch (error) {
  await invoke("benchmark_result", { result: { error: String(error), stack: error.stack } });
}
