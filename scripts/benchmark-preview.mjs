// Loaded only by the standalone native benchmark; no test hooks in the product.
(async () => {
  const { invoke } = await import("/node_modules/@tauri-apps/api/core.js");
  try {
    const baselineOnly = await invoke("benchmark_baseline");
    const { engineCall, snapshotSchema } = await import("/src/editor/lib/engine.ts");
    const { preparePreview } = await import("/src/editor/playback/lib/preview-buffer.ts");
    const { streamPreview } = await import("/src/editor/playback/lib/preview-stream.ts");
    const { previewSettingsSchema, previewFrames, previewSize } = await import("/src/editor/playback/lib/preview-plan.ts");
    await engineCall("file.openDemoProject");
    const { comp } = snapshotSchema.parse(await engineCall("l8.snapshot"));
    if (!comp) throw new Error("Demo composition missing");
    const results = [];
    for (const { side, count } of [{ side: 320, count: 30 }, { side: 640, count: 30 }, { side: 640, count: 300 }]) {
      const settings = previewSettingsSchema.parse({ loop: true, resolution: "custom", customResolution: Math.ceil(Math.max(comp.width, comp.height) / side),
        plan: { start: 0, first: 0, end: count - 1, step: 1, fps: comp.frameRate } });
      const indices = previewFrames(settings);
      const size = previewSize(comp.width, comp.height, indices.length, settings);
      const options = { comp: comp.id, settings, width: comp.width, height: comp.height, frameRate: comp.frameRate, signal: new AbortController().signal, onProgress: () => {} };
      const measure = async (render) => {
        const start = performance.now();
        await render();
        return performance.now() - start;
      };
      const legacy = async () => {
        for (const frame of indices) {
          const image = await engineCall("l8.frame", { time: frame / comp.frameRate, maxSide: Math.max(size.width, size.height) });
          const bytes = Uint8Array.from(atob(image.src.split(",")[1]), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }), { resizeWidth: size.width, resizeHeight: size.height });
          bitmap.close();
        }
      };
      const native = async () => { const buffer = await preparePreview(options); buffer.dispose(); };
      await engineCall("edit.purge", { what: "memory" });
      const legacyMs = await measure(legacy);
      if (baselineOnly) {
        results.push({ width: size.width, height: size.height, frames: indices.length, legacyMs });
        await invoke("benchmark_progress", { result: results.at(-1) });
        continue;
      }
      await engineCall("edit.purge", { what: "memory" });
      const nativeMs = await measure(native);
      const warmedNativeMs = await measure(native);
      const bitmaps = new Map();
      const bitmapMs = count <= 30 ? await measure(async () => {
        try {
          await streamPreview({ comp: comp.id, frames: indices, frameRate: comp.frameRate, maxSide: Math.max(size.width, size.height), signal: options.signal,
            onFrame: async (frame) => { bitmaps.set(frame.frame, "sourceFrame" in frame ? bitmaps.get(frame.sourceFrame) : await createImageBitmap(new ImageData(frame.rgba, frame.width, frame.height))); } });
        } finally { for (const bitmap of new Set(bitmaps.values())) bitmap.close(); }
      }) : null;
      const pixels = await preparePreview(options);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext("2d", { alpha: false });
      const pixelPresentationMs = await measure(async () => { for (const image of pixels.frames.values()) context.putImageData(image, 0, 0); });
      const last = pixels.frames.get(indices.at(-1));
      const displayed = context.getImageData(0, 0, size.width, size.height);
      if (!displayed.data.every((value, index) => value === last.data[index])) throw new Error("Canvas pixels differ from the native frame");
      pixels.dispose();
      await invoke("benchmark_background");
      const hiddenMs = await measure(native);
      const completedWhileHidden = await invoke("benchmark_foreground");
      results.push({ width: size.width, height: size.height, frames: indices.length, legacyMs, nativeMs, warmedNativeMs, bitmapMs, pixelPresentationMs, pixelMatch: true, hiddenMs,
        speedupSameBuild: legacyMs / nativeMs, completedWhileHidden });
      await invoke("benchmark_progress", { result: results.at(-1) });
    }
    await engineCall("file.newProject");
    await engineCall("comp.new", { width: 640, height: 360, duration: 10, frameRate: 30 });
    await engineCall("layer.newSolid", { color: "#ff8000" });
    await engineCall("layer.newText", { text: "Static title" });
    const staticComp = snapshotSchema.parse(await engineCall("l8.snapshot")).comp;
    const staticSettings = previewSettingsSchema.parse({ loop: true, plan: { start: 0, first: 0, end: 299, step: 1, fps: 30 } });
    const staticSize = previewSize(640, 360, 300, staticSettings);
    const staticLegacyStart = performance.now();
    for (let frame = 0; frame < 300; frame++) {
      const image = await engineCall("l8.frame", { time: frame / 30, maxSide: Math.max(staticSize.width, staticSize.height) });
      const bytes = Uint8Array.from(atob(image.src.split(",")[1]), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }), { resizeWidth: staticSize.width, resizeHeight: staticSize.height });
      bitmap.close();
    }
    const staticLegacyMs = performance.now() - staticLegacyStart;
    if (baselineOnly) {
      await invoke("benchmark_result", { result: { baseline: true, platform: navigator.platform, userAgent: navigator.userAgent, results,
        static: { frames: 300, width: staticSize.width, height: staticSize.height, legacyMs: staticLegacyMs } } });
      return;
    }
    const staticStart = performance.now();
    const buffer = await preparePreview({ comp: staticComp.id, settings: staticSettings, width: 640, height: 360, frameRate: 30,
      signal: new AbortController().signal, onProgress: () => {} });
    const staticMs = performance.now() - staticStart;
    const uniqueImages = new Set(buffer.frames.values()).size;
    buffer.dispose();
    await invoke("benchmark_result", { result: { platform: navigator.platform, userAgent: navigator.userAgent, results,
      static: { frames: 300, width: staticSize.width, height: staticSize.height, uniqueImages, ms: staticMs, legacyMs: staticLegacyMs, speedupSameBuild: staticLegacyMs / staticMs } } });
  } catch (error) {
    await invoke("benchmark_result", { result: { error: String(error), stack: error instanceof Error ? error.stack : undefined } });
  }
})();
