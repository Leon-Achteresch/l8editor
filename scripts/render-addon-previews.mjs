import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const STRIP = ".strip.png";
const TARGET = "src/editor/addons/previews";
const [rendered] = process.argv.slice(2);
const strips = rendered ?? mkdtempSync(path.join(tmpdir(), "l8-addons-"));

try {
  if (!rendered) {
    execFileSync("cargo", ["test", "-p", "l8engine-engine", "--lib", "--", "--ignored", "render_addon_previews"], {
      cwd: "src-tauri/engine", stdio: "inherit", env: { ...process.env, L8_ADDON_OUT: strips },
    });
  }
  mkdirSync(TARGET, { recursive: true });
  for (const name of readdirSync(strips).filter((file) => file.endsWith(STRIP))) {
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(strips, name), "-c:v", "libwebp", "-quality", "62", "-compression_level", "6",
      path.join(TARGET, `${name.slice(0, -STRIP.length)}.webp`)]);
  }
} finally {
  if (!rendered) rmSync(strips, { recursive: true, force: true });
}
