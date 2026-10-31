/// <reference types="node" />
// @vitest-environment node
import { Buffer } from "node:buffer";
import { readFileSync, existsSync } from "node:fs";
import { expect, it } from "vitest";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));

it("ships the l8 icons referenced by the desktop bundle and browser", () => {
  const config: unknown = JSON.parse(read("src-tauri/tauri.conf.json").toString());
  if (typeof config !== "object" || config === null || !("bundle" in config)) throw new Error("Missing bundle config");
  const bundle = config.bundle;
  if (typeof bundle !== "object" || bundle === null || !("icon" in bundle) || !Array.isArray(bundle.icon)) throw new Error("Missing icons");
  for (const path of bundle.icon) {
    if (typeof path !== "string") throw new Error("Invalid icon path");
    expect(existsSync(new URL(`src-tauri/${path}`, root))).toBe(true);
    expect(read(`src-tauri/${path}`).length).toBeGreaterThan(100);
  }
  expect(read("src-tauri/icons/icon.icns").subarray(0, 4).toString()).toBe("icns");
  expect(read("src-tauri/icons/icon.ico").subarray(0, 4)).toEqual(Buffer.from([0, 0, 1, 0]));
  expect(read("src-tauri/icons/32x32.png").readUInt32BE(16)).toBe(32);
  expect(read("src-tauri/icons/128x128.png").readUInt32BE(16)).toBe(128);
  const html = read("index.html").toString();
  expect(html).toContain('href="/brand/l8-editor.svg"');
  expect(html).toContain('href="/brand/l8-editor.png"');
});
