import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { openStageBrowser } from "./lib/stage-browser.mjs";

const fontDir = fileURLToPath(new URL("../src-tauri/engine/assets/fonts/", import.meta.url));
const DEFAULT_FONTS = { "Inter:400": "Inter-Regular.ttf", "Inter:500": "Inter-Medium.ttf", "Inter:600": "Inter-SemiBold.ttf", "Inter:700": "Inter-Bold.ttf" };
const SAMPLES = { preview: 12, schnell: 10, fein: 32 };
const SOUND_RATE = 48_000;

const { values: options, positionals: scenes } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: "string", default: "1280x720" },
    out: { type: "string", default: "stage-gallery" },
    times: { type: "string" },
    count: { type: "string", default: "6" },
    duration: { type: "string", default: "6" },
    fps: { type: "string", default: "30" },
    quality: { type: "string", default: "preview" },
    samples: { type: "string" },
    columns: { type: "string", default: "3" },
    media: { type: "string", multiple: true, default: [] },
    font: { type: "string", multiple: true, default: [] },
    camera: { type: "string" },
    video: { type: "boolean", default: false },
    sound: { type: "boolean", default: false },
    layout: { type: "boolean", default: false },
    transparent: { type: "boolean", default: false },
    gpu: { type: "boolean", default: false },
    bench: { type: "boolean", default: false },
  },
});

if (scenes.length === 0) throw new Error("Aufruf: bun scripts/stage-gallery.mjs <szene.js> [--times 1,2] [--video] [--sound] [--size 1920x1080] [--out ordner]");

const [width, height] = options.size.split("x").map(Number);
const fps = Number(options.fps);
const duration = Number(options.duration);
const out = resolve(options.out);
mkdirSync(out, { recursive: true });

function ffmpeg(args) {
  const child = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["pipe", "inherit", "inherit"] });
  const done = once(child, "exit").then(([code]) => { if (code !== 0) throw new Error(`ffmpeg endete mit ${code}.`); });
  return { write: (data) => child.stdin.write(data) || once(child.stdin, "drain"), finish: () => { child.stdin.end(); return done; } };
}

const raw = (frame, rate = 1) => ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${frame.width}x${frame.height}`, "-r", String(rate), "-i", "-"];

async function writePng(frame, path) {
  const encoder = ffmpeg([...raw(frame), "-frames:v", "1", path]);
  await encoder.write(frame.pixels);
  await encoder.finish();
}

function writeWav(samples, path) {
  const header = Buffer.alloc(44);
  const bytes = samples.length * 4;
  header.write("RIFF", 0); header.writeUInt32LE(36 + bytes, 4); header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(3, 20); header.writeUInt16LE(2, 22);
  header.writeUInt32LE(SOUND_RATE, 24); header.writeUInt32LE(SOUND_RATE * 8, 28); header.writeUInt16LE(8, 32); header.writeUInt16LE(32, 34);
  header.write("data", 36); header.writeUInt32LE(bytes, 40);
  writeFileSync(path, Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, bytes)]));
}

const MEDIA_KINDS = { png: "image", jpg: "image", jpeg: "image", webp: "image", svg: "svg", mp4: "video", mov: "video", webm: "video", glb: "model" };
const times = options.video ? null : options.times?.split(",").map(Number) ?? Array.from({ length: Number(options.count) }, (_, index) => ((index + 0.5) * duration) / Number(options.count));

const browser = await openStageBrowser();
try {
  if (options.gpu) console.log(await browser.page.evaluate(`(() => { const gl = document.createElement("canvas").getContext("webgl2"); return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL); })()`));
  const fonts = [...Object.entries(DEFAULT_FONTS).map(([name, file]) => [name, join(fontDir, file)]), ...options.font.map((entry) => entry.split("="))]
    .map(([name, path]) => ({ family: name.split(":")[0], weight: Number(name.split(":")[1] ?? 400), url: browser.addFile(path) }));
  const media = options.media.map((entry) => {
    const [name, path, size = "0x0", length = "0"] = entry.split("=");
    const [mediaWidth, mediaHeight] = size.split("x").map(Number);
    return { name, url: browser.addFile(resolve(path)), kind: MEDIA_KINDS[path.split(".").pop().toLowerCase()] ?? "image", width: mediaWidth, height: mediaHeight, duration: Number(length) };
  });
  for (const path of scenes) {
    const name = basename(path).replace(/\.js$/, "");
    const indexes = times?.map((time) => Math.round(time * fps)) ?? null;
    const job = {
      id: "gallery", kind: options.video ? "render" : "preview", code: readFileSync(path, "utf8"), width, height, fps, duration,
      transparent: options.transparent, samples: Number(options.samples ?? SAMPLES[options.quality]), indexes, media, fonts,
      camera: options.camera ? JSON.parse(readFileSync(options.camera, "utf8")) : null,
    };
    const pictures = [];
    let film = null;
    const silent = join(out, `${name}-stumm.mp4`);
    const wav = join(out, `${name}.wav`);
    let hasWav = false;
    const result = await browser.run(job, {
      layout: options.layout,
      bench: options.bench,
      sound: options.sound || options.video,
      onSound(samples) { writeWav(samples, wav); hasWav = true; },
      async onFrame(frame) {
        if (options.video) {
          film ??= ffmpeg([...raw(frame, fps), "-c:v", "libx264", "-crf", "16", "-preset", "fast", "-pix_fmt", "yuv420p", silent]);
          return film.write(frame.pixels);
        }
        const picture = join(out, `${name}-${times[frame.position]}.png`);
        pictures.push(picture);
        return writePng(frame, picture);
      },
    });
    if (film) {
      await film.finish();
      const inputs = hasWav ? ["-i", silent, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest"] : ["-i", silent, "-c", "copy"];
      await ffmpeg([...inputs, join(out, `${name}.mp4`)]).finish();
    }
    if (pictures.length > 1) {
      const columns = Math.min(Number(options.columns), pictures.length);
      const rows = Math.ceil(pictures.length / columns);
      const tileWidth = Math.min(width, Math.round(1920 / columns / 2) * 2);
      const inputs = pictures.flatMap((picture) => ["-i", picture]);
      const joined = pictures.map((_, index) => `[${index}:v]`).join("");
      await ffmpeg([...inputs, "-filter_complex", `${joined}concat=n=${pictures.length}:v=1:a=0,scale=${tileWidth}:-2,tile=${columns}x${rows}:padding=6:color=0x808080`, "-frames:v", "1", join(out, `${name}-bogen.png`)]).finish();
    }
    const spent = result.frames.map(({ ms }) => ms);
    console.log(JSON.stringify({ scene: name, error: result.error, startMs: result.startMs, soundMs: result.soundMs, ms: spent.length > 12 ? { frames: spent.length, average: Math.round(spent.reduce((sum, ms) => sum + ms, 0) / spent.length), max: Math.max(...spent) } : spent, log: result.log }));
    if (options.layout) writeFileSync(join(out, `${name}-layout.json`), JSON.stringify(result.layouts, null, 1));
  }
} finally {
  await browser.close();
}
