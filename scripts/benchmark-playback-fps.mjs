import { invoke } from "@tauri-apps/api/core";
import { engineCall, snapshotSchema } from "../src/editor/lib/engine";
import { preparePreview } from "../src/editor/playback/lib/preview-buffer";
import { previewSettingsSchema } from "../src/editor/playback/lib/preview-plan";
import { measurePlayback } from "./lib/measure-playback.mjs";

try {
  const parameters = new URLSearchParams(location.search);
  const seconds = Number(parameters.get("seconds") ?? 60);
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 600) throw new Error("seconds must be an integer from 5 to 600");
  await engineCall("file.openDemoProject");
  await engineCall("comp.settings", { frameRate: 60 });
  const { comp } = snapshotSchema.parse(await engineCall("l8.snapshot"));
  if (!comp || comp.width !== 1920 || comp.height !== 1080 || comp.frameRate !== 60) throw new Error("60fps Full-HD demo unavailable");
  // WebKit may quantize timers to 1 ms. A measured 17 ms gap alone then does
  // not prove a 16.67 ms deadline miss; retain both raw and definite counts.
  let previous = performance.now();
  let timerQuantumMs = Infinity;
  const calibrationStart = previous;
  while (performance.now() - calibrationStart < 25) {
    const now = performance.now();
    if (now > previous) timerQuantumMs = Math.min(timerQuantumMs, now - previous);
    previous = now;
  }
  if (!Number.isFinite(timerQuantumMs)) throw new Error("Monotonic clock calibration failed");
  const results = [];
  for (const count of [30, 300]) {
    const mode = count === 30 ? "ram" : "temporary";
    if (parameters.has("mode") && parameters.get("mode") !== mode) continue;
    await engineCall("edit.purge", { what: "memory" });
    const controller = new AbortController();
    const settings = previewSettingsSchema.parse({ loop: true, resolution: "full",
      plan: { start: 0, first: 0, end: count - 1, step: 1, fps: 60 } });
    const started = performance.now();
    let measurement;
    let readyBuffer;
    let startupMs;
    let productionMs;
    const preparation = preparePreview({ comp: comp.id, settings, width: comp.width, height: comp.height,
      frameRate: comp.frameRate, signal: controller.signal, onProgress: () => {},
      onReady: (buffer) => {
        readyBuffer = buffer;
        startupMs = performance.now() - started;
        measurement = measurePlayback({ buffer, settings, seconds, timerQuantumMs });
      } }).then((buffer) => { productionMs = performance.now() - started; return buffer; });
    // Attach rejection handling immediately while the player is running.
    const prepared = preparation.then((buffer) => ({ buffer }), (error) => ({ error }));
    try {
      while (!measurement) {
        const state = await Promise.race([prepared, new Promise((resolve) => setTimeout(() => resolve(null), 10))]);
        if (state?.error) throw state.error;
      }
      const live = await measurement;
      const complete = await prepared;
      if (complete.error) throw complete.error;
      const buffer = complete.buffer;
      const result = { mode, phase: "progressive", frames: count, width: buffer.width, height: buffer.height,
        startupMs, productionMs, productionFps: count * 1000 / productionMs, ...live };
      results.push(result);
      await invoke("benchmark_progress", { result });
      if (mode === "temporary") {
        await buffer.waitForFrame?.(0, controller.signal);
        const cached = { mode, phase: "cached", frames: count, width: buffer.width, height: buffer.height,
          ...await measurePlayback({ buffer, settings, seconds, timerQuantumMs }) };
        results.push(cached);
        await invoke("benchmark_progress", { result: cached });
      }
    } finally { controller.abort(); readyBuffer?.dispose(); }
  }
  await invoke("benchmark_result", { result: { targetFps: 60, frameBudgetMs: 1000 / 60, secondsPerCase: seconds,
    scope: "real native renderer, binary IPC, bounded cache and production canvas player; no Editor/AppShell/React UI; canvas submissions, not physical display scanout",
    budgetPassed: results.length > 0 && results.every((result) => result.strictBudgetPassed && result.visible), results } });
} catch (error) {
  await invoke("benchmark_result", { result: { error: String(error), stack: error instanceof Error ? error.stack : undefined } });
}
