import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { openFakeWebView, runScript } from "./lib/fake-webview.mjs";

const DURATION = 10;
const USER_SETTINGS = { loop: false, resolution: "auto", range: "workArea", playFrom: "rangeStart", frameRate: null, skip: 2 };
const PLAYER_POLL_MS = 4;
const IMAGE = { src: "data:image/png;base64,", width: 16, height: 9 };

globalThis.Image = class { naturalWidth = IMAGE.width; naturalHeight = IMAGE.height; decode() {} };

function openFakePlayer({ showsEvery }) {
  const state = { fps: 0, time: 0, settings: { ...USER_SETTINGS } };
  return openFakeWebView({
    state,
    html: `<button aria-label="Vorschau wiedergeben"></button><canvas class="playback-canvas" width="${IMAGE.width}" height="${IMAGE.height}"></canvas><div class="cache-bar"></div>`,
    engine(command, params) {
      if (command === "comp.settings") { state.fps = params.frameRate; return { frameRate: state.fps, duration: DURATION, width: params.width, height: params.height }; }
      if (command === "time.set") state.time = params.time;
      if (command === "l8.frame") return IMAGE;
      if (command === "playback.settings.get") return state.settings;
      if (command === "playback.settings.set") { const { shortcut: _shortcut, ...changed } = params; Object.assign(state.settings, changed); }
    },
    onLoad() {
      const button = document.querySelector("button");
      const canvas = document.querySelector("canvas");
      let playing;
      button.addEventListener("click", () => {
        if (playing) {
          clearInterval(playing);
          playing = undefined;
          button.setAttribute("aria-label", "Vorschau wiedergeben");
          return;
        }
        button.setAttribute("aria-label", "Vorschau anhalten");
        document.querySelector(".cache-bar").innerHTML = '<span style="width: 60%"></span><span style="width: 40%"></span>';
        const context = new WebGL2RenderingContext(canvas);
        const started = performance.now();
        const { fps, time } = state;
        let shown = -1;
        playing = setInterval(() => {
          const tick = Math.floor((performance.now() - started) * fps / 1000);
          if (tick === shown || tick % showsEvery !== 0) return;
          shown = tick;
          canvas.dataset.frame = String((Math.round(time * fps) + tick) % (DURATION * fps));
          context.drawArrays();
        }, PLAYER_POLL_MS);
      });
    },
  });
}

it("separates passed, limited and failed runs and compares them with an earlier file", async () => {
  const folder = await mkdtemp(join(tmpdir(), "l8-pacing-"));
  const files = [join(folder, "smooth.json"), join(folder, "skipping.json")];
  try {
    const smooth = await openFakePlayer({ showsEvery: 1 });
    const first = await runScript("scripts/preview-pacing.mjs", ["--port", smooth.port, "--fps", "10,240", "--seconds", 1, "--on-time", 0, "--hangs", 99, "--out", files[0]]);
    smooth.close();
    expect(smooth.state.settings).toEqual(USER_SETTINGS);
    expect(first.output).toContain("BESTANDEN  demo · 10 FPS · erster Start");
    expect(first.output).toContain("das Projekt braucht 240 FPS");
    expect(first.code).toBe(2);
    const results = JSON.parse(await readFile(files[0], "utf8"));
    expect(results.map(({ fps, phase, status }) => [fps, phase, status])).toEqual([
      [10, "fresh", "passed"], [10, "cached", "passed"], [240, "fresh", "limited"], [240, "cached", "limited"]]);
    expect(results[1].pixels.difference).toBe(0);
    expect(results[0].preparedMs).toBeGreaterThanOrEqual(0);

    const skipping = await openFakePlayer({ showsEvery: 3 });
    const second = await runScript("scripts/preview-pacing.mjs", ["--port", skipping.port, "--fps", 10, "--seconds", 1, "--out", files[1], "--compare", files[0]]);
    skipping.close();
    expect(second.output).toContain("VERSTOSS  demo · 10 FPS · erster Start");
    expect(second.output).toContain("Budget 99 %");
    expect(second.output).toContain("Vergleich mit vorher: · pünktlich");
    expect(second.code).toBe(1);
  } finally { await rm(folder, { recursive: true, force: true }); }
}, 90_000);
