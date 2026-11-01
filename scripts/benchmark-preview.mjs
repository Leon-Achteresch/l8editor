// Loaded only by the standalone native benchmark; no test hooks in the product.
(async () => {
  const { invoke } = await import("/node_modules/@tauri-apps/api/core.js");
  try {
    const baselineOnly = await invoke("benchmark_baseline");
    const nativeOnly = !baselineOnly && new URLSearchParams(location.search).has("nativeOnly");
    const fullHd = new URLSearchParams(location.search).has("fullHd");
    const { engineCall, snapshotSchema } = await import("/src/editor/lib/engine.ts");
    const { preparePreview } = await import("/src/editor/playback/lib/preview-buffer.ts");
    const { streamPreview } = await import("/src/editor/playback/lib/preview-stream.ts");
    const { createPreviewRaster } = await import("/src/editor/playback/lib/preview-raster.ts");
    const { createPreviewClock } = await import("/src/editor/playback/lib/preview-clock.ts");
    const { playPreview } = await import("/src/editor/playback/lib/preview-player.ts");
    const { previewSettingsSchema, previewFrames, previewSize } = await import("/src/editor/playback/lib/preview-plan.ts");
    await engineCall("file.openDemoProject");
    const { comp } = snapshotSchema.parse(await engineCall("l8.snapshot"));
    if (!comp) throw new Error("Demo composition missing");
    const measureNative = async (options) => {
      const canvas = document.createElement("canvas");
      document.body.append(canvas);
      const clock = createPreviewClock();
      let stop;
      let startupMs = null;
      let framesAtStart = null;
      let playerError;
      const start = performance.now();
      let buffer;
      try {
        await engineCall("playback.settings.get", { shortcut: "spacebar" });
        buffer = await preparePreview({ ...options, onReady: (ready) => {
          stop = playPreview({ settings: options.settings, buffer: ready, canvas, frameRate: options.frameRate, clock,
            onEnd: () => {}, onError: (error) => { playerError = error; } });
          startupMs = performance.now() - start;
          framesAtStart = ready.frames.size;
        } });
        const ms = performance.now() - start;
        if (playerError) throw playerError;
        if (startupMs === null) throw new Error("Playback did not start");
        return { ms, startupMs, framesAtStart, completedFrames: buffer.preparedFrames, uniqueImages: new Set(buffer.frames.values()).size };
      } finally { stop?.(); buffer?.dispose(); canvas.remove(); }
    };
    const results = [];
    const cases = fullHd ? [{ side: 1920, count: 30 }, { side: 1920, count: 300 }, { side: 1920, count: 300, first: 270 }]
      : [{ side: 320, count: 30 }, { side: 640, count: 30 }, { side: 640, count: 300 }, ...(baselineOnly ? [] : [{ side: 640, count: 300, first: 270 }])];
    for (const { side, count, first = 0 } of cases) {
      const settings = previewSettingsSchema.parse({ loop: true, resolution: "custom", customResolution: Math.ceil(Math.max(comp.width, comp.height) / side),
        plan: { start: 0, first, end: count - 1, step: 1, fps: comp.frameRate } });
      const indices = previewFrames(settings);
      const size = previewSize(comp.width, comp.height, settings);
      if (fullHd && (size.width !== 1920 || size.height !== 1080)) throw new Error("Full HD was reduced");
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
      await engineCall("edit.purge", { what: "memory" });
      const legacyMs = nativeOnly ? null : await measure(legacy);
      if (baselineOnly) {
        results.push({ width: size.width, height: size.height, frames: indices.length, legacyMs });
        await invoke("benchmark_progress", { result: results.at(-1) });
        continue;
      }
      await engineCall("edit.purge", { what: "memory" });
      const native = await measureNative(options);
      const warmed = await measureNative(options);
      const nativeMs = native.ms;
      const warmedNativeMs = warmed.ms;
      const bitmaps = new Map();
      const bitmapMs = !nativeOnly && count <= 30 ? await measure(async () => {
        try {
          await streamPreview({ comp: comp.id, frames: indices, frameRate: comp.frameRate, maxSide: Math.max(size.width, size.height), signal: options.signal,
            onFrame: async (frame) => { bitmaps.set(frame.frame, "sourceFrame" in frame ? bitmaps.get(frame.sourceFrame) : await createImageBitmap(new ImageData(frame.rgba, frame.width, frame.height))); } });
        } finally { for (const bitmap of new Set(bitmaps.values())) bitmap.close(); }
      }) : null;
      const pixels = await preparePreview(options);
      const storedPixelBytes = [...new Set(pixels.frames.values())].reduce((bytes, image) => bytes +
        ("data" in image ? image.data.byteLength : image.patches.reduce((size, patch) => size + patch.rgba.byteLength, 0)), 0);
      const raster = createPreviewRaster(pixels);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext("2d", { alpha: false });
      const pixelPresentationMs = await measure(async () => { for (const frame of indices) {
        await pixels.waitForFrame?.(frame, options.signal);
        context.putImageData(raster(frame), 0, 0);
      } });
      const last = raster(indices.at(-1));
      const displayed = context.getImageData(0, 0, size.width, size.height);
      if (!displayed.data.every((value, index) => value === last.data[index])) throw new Error("Canvas pixels differ from the native frame");
      for (const frame of [...new Set([indices[0], indices[Math.floor(indices.length / 2)], indices.at(-1)])]) {
        await pixels.waitForFrame?.(frame, options.signal);
        const reference = await engineCall("l8.frame", { time: frame / comp.frameRate, maxSide: Math.max(size.width, size.height) });
        const bytes = Uint8Array.from(atob(reference.src.split(",")[1]), (character) => character.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
        const expected = context.getImageData(0, 0, size.width, size.height);
        const actual = raster(frame);
        if (!expected.data.every((value, index) => value === actual.data[index])) throw new Error(`Reconstructed pixels differ at frame ${frame}`);
      }
      // The first block has been evicted by the distant pixel checks. Include
      // its asynchronous reload when measuring a restart from the finished cache.
      const restartStarted = performance.now();
      await engineCall("playback.settings.get", { shortcut: "spacebar" });
      await pixels.waitForFrame?.(settings.plan.first, options.signal);
      let restartError;
      const stopRestart = playPreview({ settings, buffer: pixels, canvas, frameRate: comp.frameRate, clock: createPreviewClock(),
        onEnd: () => {}, onError: (error) => { restartError = error; } });
      const cachedStartupMs = performance.now() - restartStarted;
      stopRestart();
      if (restartError) throw restartError;
      pixels.dispose();
      await invoke("benchmark_background");
      const hidden = await measureNative(options);
      const hiddenMs = hidden.ms;
      const completedWhileHidden = await invoke("benchmark_foreground");
      results.push({ width: size.width, height: size.height, frames: indices.length, firstFrame: first, cacheMode: pixels.preload ? "temporary" : "ram",
        startupMs: native.startupMs, warmedStartupMs: warmed.startupMs, hiddenStartupMs: hidden.startupMs, cachedStartupMs,
        framesAtStart: native.framesAtStart, completedFrames: native.completedFrames,
        legacyMs, nativeMs, warmedNativeMs, bitmapMs, storedPixelBytes, pixelPresentationMs, pixelMatch: true, hiddenMs,
        speedupSameBuild: legacyMs === null ? null : legacyMs / nativeMs, completedWhileHidden });
      await invoke("benchmark_progress", { result: results.at(-1) });
    }
    await engineCall("file.newProject");
    const staticWidth = fullHd ? 1920 : 640;
    const staticHeight = fullHd ? 1080 : 360;
    await engineCall("comp.new", { width: staticWidth, height: staticHeight, duration: 10, frameRate: 30 });
    await engineCall("layer.newSolid", { color: "#ff8000" });
    await engineCall("layer.newText", { text: "Static title" });
    const staticComp = snapshotSchema.parse(await engineCall("l8.snapshot")).comp;
    const staticSettings = previewSettingsSchema.parse({ loop: true, plan: { start: 0, first: 0, end: 299, step: 1, fps: 30 } });
    const staticSize = previewSize(staticWidth, staticHeight, staticSettings);
    const staticLegacyStart = performance.now();
    for (let frame = 0; !nativeOnly && frame < 300; frame++) {
      const image = await engineCall("l8.frame", { time: frame / 30, maxSide: Math.max(staticSize.width, staticSize.height) });
      const bytes = Uint8Array.from(atob(image.src.split(",")[1]), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }), { resizeWidth: staticSize.width, resizeHeight: staticSize.height });
      bitmap.close();
    }
    const staticLegacyMs = nativeOnly ? null : performance.now() - staticLegacyStart;
    if (baselineOnly) {
      await invoke("benchmark_result", { result: { baseline: true, platform: navigator.platform, userAgent: navigator.userAgent, results,
        static: { frames: 300, width: staticSize.width, height: staticSize.height, legacyMs: staticLegacyMs } } });
      return;
    }
    const staticResult = await measureNative({ comp: staticComp.id, settings: staticSettings, width: staticWidth, height: staticHeight, frameRate: 30,
      signal: new AbortController().signal, onProgress: () => {} });
    const staticMs = staticResult.ms;
    const budgetMs = 500;
    const budgetPassed = results.every((result) => Math.max(result.startupMs, result.warmedStartupMs, result.hiddenStartupMs, result.cachedStartupMs) <= budgetMs
      && result.completedFrames === result.frames && result.completedWhileHidden && result.pixelMatch) && staticResult.startupMs <= budgetMs;
    await invoke("benchmark_result", { result: { platform: navigator.platform, userAgent: navigator.userAgent, budgetMs,
      budgetMetric: "playbackStartupMs", budgetPassed, nativeOnly, fullHd, results,
      static: { frames: 300, width: staticSize.width, height: staticSize.height, uniqueImages: staticResult.uniqueImages,
        startupMs: staticResult.startupMs, ms: staticMs, legacyMs: staticLegacyMs, speedupSameBuild: staticLegacyMs === null ? null : staticLegacyMs / staticMs } } });
  } catch (error) {
    await invoke("benchmark_result", { result: { error: String(error), stack: error instanceof Error ? error.stack : undefined } });
  }
})();
