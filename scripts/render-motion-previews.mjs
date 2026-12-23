import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const STRIP = ".strip.png";
const WORKERS = 4;
const run = promisify(execFile);
const target = "src/editor/effects/previews";
const [rendered] = process.argv.slice(2);
const frames = rendered ?? mkdtempSync(path.join(tmpdir(), "l8-motion-"));

try {
  if (!rendered) {
    execFileSync("cargo", ["test", "-p", "l8engine-engine", "--lib", "--", "--ignored", "render_motion_previews"], {
      cwd: "src-tauri/engine", stdio: "inherit", env: { ...process.env, L8_MOTION_OUT: frames },
    });
  }
  mkdirSync(target, { recursive: true });
  const strips = readdirSync(frames).filter((name) => name.endsWith(STRIP));
  const waiting = [...strips];
  const convert = async () => {
    for (let name = waiting.pop(); name; name = waiting.pop()) {
      await run("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(frames, name), "-c:v", "libwebp", "-quality", "62", "-compression_level", "6",
        path.join(target, `${name.slice(0, -STRIP.length)}.webp`)]);
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, convert));
  const posters = path.join(frames, "posters.json");
  if (existsSync(posters)) copyFileSync(posters, path.join(target, "posters.json"));
  console.log(`${strips.length} Vorschauen geschrieben.`);
} finally {
  if (!rendered) rmSync(frames, { recursive: true, force: true });
}
