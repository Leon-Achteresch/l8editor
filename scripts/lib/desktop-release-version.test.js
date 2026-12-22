// @vitest-environment node
import { expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { latestPublishedVersion, requireStableVersion, selectReleaseVersion } from "./desktop-release-version.mjs";
import { setDesktopVersion } from "./set-desktop-version.mjs";

it("raises the version by the size of the changes", () => {
  const select = (level, overrides = {}) => selectReleaseVersion({ source: "1.5.0", published: "1.5.0", reserved: ["1.5.0"], level, ...overrides });
  expect(select("patch")).toBe("1.5.1");
  expect(select("minor")).toBe("1.6.0");
  expect(select("major")).toBe("2.0.0");
  expect(select("minor", { source: "2.0.0" })).toBe("2.0.0");
  expect(select("minor", { source: "1.4.0" })).toBe("1.6.0");
  expect(select("minor", { published: null, reserved: [] })).toBe("1.5.0");
});
it("skips versions that a tag or a draft already uses", () => {
  expect(selectReleaseVersion({ source: "1.5.0", published: "1.5.0", reserved: ["1.6.0", "1.6.1"], level: "minor" })).toBe("1.6.2");
  expect(selectReleaseVersion({ source: "2.0.0", published: "1.5.0", reserved: ["2.0.0"], level: "patch" })).toBe("2.0.1");
});
it("finds the newest published version by number, not by date or text", () => {
  const release = (tag_name, extra) => ({ tag_name, draft: false, prerelease: false, ...extra });
  expect(latestPublishedVersion([release("v1.9.0"), release("v1.10.0"), release("v2.0.0", { draft: true }), release("v3.0.0", { prerelease: true }), release("v4.0.0-beta"), release("nightly")])).toBe("1.10.0");
  expect(latestPublishedVersion([])).toBeNull();
});
it.each(["", "0.1.0-beta", "01.0.0", "1.2.9007199254740992"])("rejects invalid release version %s", (version) => {
  expect(() => requireStableVersion(version)).toThrow();
});
it.each([
  { platform: "Unix", newline: "\n" },
  { platform: "Windows", newline: "\r\n" },
])("materializes identical versions while preserving $platform Rust file line endings", async ({ newline }) => {
  const directory = await mkdtemp(join(tmpdir(), "l8-version-"));
  try {
    await mkdir(join(directory, "src-tauri"));
    await writeFile(join(directory, "package.json"), '{"name":"l8editor","version":"0.1.0"}');
    await writeFile(join(directory, "src-tauri/tauri.conf.json"), '{"version":"0.1.0"}');
    const cargo = ['[package]', 'name = "l8editor"', 'version = "0.1.0"', ''].join(newline);
    const lock = ['[[package]]', 'name = "other"', 'version = "2.0.0"', '', '[[package]]', 'name = "l8editor"', 'version = "0.1.0"', ''].join(newline);
    await writeFile(join(directory, "src-tauri/Cargo.toml"), cargo);
    await writeFile(join(directory, "src-tauri/Cargo.lock"), lock);
    await setDesktopVersion(pathToFileURL(`${directory}/`), "0.1.3");
    expect(JSON.parse(await readFile(join(directory, "package.json"), "utf8")).version).toBe("0.1.3");
    expect(JSON.parse(await readFile(join(directory, "src-tauri/tauri.conf.json"), "utf8")).version).toBe("0.1.3");
    expect(await readFile(join(directory, "src-tauri/Cargo.toml"), "utf8")).toBe(cargo.replace('version = "0.1.0"', 'version = "0.1.3"'));
    expect(await readFile(join(directory, "src-tauri/Cargo.lock"), "utf8")).toBe(lock.replace(`name = "l8editor"${newline}version = "0.1.0"`, `name = "l8editor"${newline}version = "0.1.3"`));
  } finally { await rm(directory, { recursive: true, force: true }); }
});
