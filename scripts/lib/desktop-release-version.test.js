// @vitest-environment node
import { expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { selectReleaseVersion, requireStableVersion } from "./desktop-release-version.mjs";
import { setDesktopVersion } from "./set-desktop-version.mjs";

const sha = "a".repeat(40);
it("starts at the source version and increments past published or reserved versions", () => {
  expect(selectReleaseVersion("0.1.0", sha, [])).toBe("0.1.0");
  const releases = [{ tag_name: "v0.1.2", target_commitish: "b".repeat(40), draft: true }, { tag_name: "v0.1.0", draft: false }];
  expect(selectReleaseVersion("0.1.0", sha, releases)).toBe("0.1.3");
  expect(selectReleaseVersion("1.0.0", sha, releases)).toBe("1.0.0");
});
it("reuses only the stable draft for the same source commit", () => {
  expect(selectReleaseVersion("0.1.0", sha, [{ tag_name: "v0.1.2", target_commitish: sha, draft: true, prerelease: false }])).toBe("0.1.2");
  expect(() => selectReleaseVersion("0.1.0", sha, [{ tag_name: "v0.1.2", target_commitish: sha, draft: false }])).toThrow("already published");
});
it.each(["", "0.1.0-beta", "01.0.0", "1.2.9007199254740992"])("rejects invalid release version %s", (version) => {
  expect(() => requireStableVersion(version)).toThrow();
});
it("materializes identical package, Tauri, Cargo and lockfile versions", async () => {
  const directory = await mkdtemp(join(tmpdir(), "l8-version-"));
  try {
    await mkdir(join(directory, "src-tauri"));
    await writeFile(join(directory, "package.json"), '{"name":"l8editor","version":"0.1.0"}');
    await writeFile(join(directory, "src-tauri/tauri.conf.json"), '{"version":"0.1.0"}');
    await writeFile(join(directory, "src-tauri/Cargo.toml"), '[package]\nname = "l8editor"\nversion = "0.1.0"\n');
    await writeFile(join(directory, "src-tauri/Cargo.lock"), '[[package]]\nname = "other"\nversion = "2.0.0"\n\n[[package]]\nname = "l8editor"\nversion = "0.1.0"\n');
    await setDesktopVersion(pathToFileURL(`${directory}/`), "0.1.3");
    expect(JSON.parse(await readFile(join(directory, "package.json"), "utf8")).version).toBe("0.1.3");
    expect(JSON.parse(await readFile(join(directory, "src-tauri/tauri.conf.json"), "utf8")).version).toBe("0.1.3");
    expect(await readFile(join(directory, "src-tauri/Cargo.toml"), "utf8")).toContain('version = "0.1.3"');
    expect(await readFile(join(directory, "src-tauri/Cargo.lock"), "utf8")).toContain('name = "other"\nversion = "2.0.0"');
    expect(await readFile(join(directory, "src-tauri/Cargo.lock"), "utf8")).toContain('name = "l8editor"\nversion = "0.1.3"');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
