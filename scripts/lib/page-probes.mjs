export const inPage = (probe, ...args) => `(${probe})(${args.map((value) => JSON.stringify(value)).join(", ")})`;

export function installDrawProbe(selector) {
  const SAME_IMAGE_MS = 1;
  const CALIBRATION_MS = 25;
  const probe = window.__drawProbe = { draws: [], ticks: [], hidden: false, timerMs: Infinity };
  for (const [prototype, method] of [[CanvasRenderingContext2D.prototype, "putImageData"], [WebGL2RenderingContext.prototype, "drawArrays"]]) {
    const original = prototype[method];
    prototype[method] = function (...args) {
      const result = original.apply(this, args);
      const now = performance.now();
      if (this.canvas.matches?.(selector) && now - (probe.draws.at(-1)?.[0] ?? -Infinity) > SAME_IMAGE_MS) probe.draws.push([now, Number(this.canvas.dataset.frame ?? -1)]);
      return result;
    };
  }
  const started = performance.now();
  for (let before = started, now = started; now - started < CALIBRATION_MS; before = now) {
    now = performance.now();
    if (now > before) probe.timerMs = Math.min(probe.timerMs, now - before);
  }
  const tick = (now) => {
    probe.ticks.push(now);
    probe.hidden ||= document.visibilityState !== "visible";
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function resetDrawProbe() {
  Object.assign(window.__drawProbe, { draws: [], ticks: [], hidden: false, pressed: null, preparedAt: null, truncated: false, stalls: 0, buffering: false, error: null });
}

export function watchPlayback(frames) {
  const WATCH_MS = 50;
  setInterval(() => {
    const probe = window.__drawProbe;
    const ranges = [...document.querySelector(".cache-bar")?.children ?? []];
    if (ranges.reduce((sum, range) => sum + Number.parseFloat(range.style.width), 0) > 100 - 100 / frames) probe.preparedAt ??= performance.now();
    const status = document.querySelector(".playback-status");
    const buffering = Boolean(status?.querySelector("progress"));
    if (buffering && !probe.buffering && probe.draws.length > 0) probe.stalls++;
    probe.buffering = buffering;
    probe.truncated ||= Boolean(status) && !buffering;
    probe.error ??= document.querySelector(".editor-error")?.textContent ?? null;
  }, WATCH_MS);
}

export function pressPlay(selector) {
  window.__drawProbe.pressed = performance.now();
  document.querySelector(selector).click();
}

export const READ_PROBE = "({ ...window.__drawProbe, until: performance.now() })";

export async function comparePixels(fps) {
  const IMAGES = 3;
  const SPACING_MS = 400;
  const TIMEOUT_MS = 5_000;
  const canvas = document.querySelector(".playback-canvas");
  const { width, height } = canvas;
  const pixelsOf = (source) => {
    const copy = document.createElement("canvas");
    copy.width = width;
    copy.height = height;
    const context = copy.getContext("2d", { willReadFrequently: true });
    context.drawImage(source, 0, 0);
    return context.getImageData(0, 0, width, height).data;
  };
  const grabbed = [];
  await new Promise((resolve) => {
    let next = 0;
    const observer = new MutationObserver(() => {
      if (performance.now() < next) return;
      next = performance.now() + SPACING_MS;
      grabbed.push({ frame: Number(canvas.dataset.frame), actual: pixelsOf(canvas) });
      if (grabbed.length === IMAGES) finish();
    });
    const timeout = setTimeout(() => finish(), TIMEOUT_MS);
    const finish = () => { observer.disconnect(); clearTimeout(timeout); resolve(); };
    observer.observe(canvas, { attributes: true, attributeFilter: ["data-frame"] });
  });
  if (grabbed.length === 0) return { error: "keine Bilder für den Pixelvergleich" };
  let difference = 0;
  for (const { frame, actual } of grabbed) {
    const reference = await window.__TAURI_INTERNALS__.invoke("l8engine_call", { command: "l8.frame", params: { time: frame / fps, maxSide: Math.max(width, height) } });
    const image = new Image();
    image.src = reference.src;
    await image.decode();
    if (image.naturalWidth !== width || image.naturalHeight !== height) return { error: `Referenz hat ${image.naturalWidth} × ${image.naturalHeight} statt ${width} × ${height} Pixel` };
    const expected = pixelsOf(image);
    for (let index = 0; index < expected.length; index++) difference = Math.max(difference, Math.abs(expected[index] - actual[index]));
  }
  return { difference, frames: grabbed.map(({ frame }) => frame) };
}
