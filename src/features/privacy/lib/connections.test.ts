// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";
import tauriConfig from "../../../../src-tauri/tauri.conf.json";
import windowsConfig from "../../../../src-tauri/tauri.windows.conf.json";
import { SETTINGS } from "@/features/settings/lib/catalogue";
import { CONNECTIONS } from "./connections";
import { PRIVACY_SUMMARY } from "./privacy-summary";

const ROOT = join(import.meta.dirname, "../../../..");
const SOURCES = ["src-tauri/src", "src-tauri/engine/crates", "src", "scripts/lib/desktop-release-config.mjs"];
const SKIPPED_FOLDERS = new Set(["tests", "test", "target", "node_modules", "benches", "examples", "ui-egui"]);
const TEST_FILE = /(_tests?|^tests?|^test_.*|^fake_.*)\.rs$|\.test\.tsx?$/;
const ADDRESS = /\b(?:https?|wss?):\/\/([^\s/"'`<>\\)?#,;]+)/g;
const ON_THIS_DEVICE = /^(localhost|127\.0\.0\.1|\[::1\]|ipc\.localhost|\{address\}\{path\})(:|$|\{)/;

const NAMED_BUT_NEVER_CONTACTED: Record<string, string> = {
  "www.w3.org": "Kennung in SVG und XML",
  "huggingface.co": "Herkunft der SAM-2-Modelle, nur aus einer Datei installierbar",
  "spdx.org": "Text der Lizenzdatei neben einem Modell",
  "developers.google.com": "Projektseite in der Modellliste",
  "getartcraft.com": "Hilfe-Links der Engine, in l8editor ausgeblendet",
  "discord.gg": "Hilfe-Links der Engine, in l8editor ausgeblendet",
  "great-ui.com": "Urhebervermerk",
  "x.com": "Urhebervermerk",
};

function filesIn(path: string): string[] {
  if (/\.\w+$/.test(path)) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : filesIn(join(path, entry.name));
    return /\.(rs|tsx?|css)$/.test(entry.name) && !TEST_FILE.test(entry.name) ? [join(path, entry.name)] : [];
  });
}

function addressesIn(path: string) {
  const [code = ""] = readFileSync(path, "utf8").split(/^#\[cfg\(test\)\]\r?\nmod \w+ \{/m);
  return [...code.matchAll(ADDRESS)].map(([, host = ""]) => ({ host: host.toLowerCase(), file: relative(ROOT, path) }));
}

function cspAddresses() {
  return [...tauriConfig.app.security.csp.matchAll(ADDRESS)].map(([, host = ""]) => ({ host, file: "tauri.conf.json (CSP)" }));
}

const found = [...SOURCES.flatMap((source) => filesIn(join(ROOT, source))).flatMap(addressesIn), ...cspAddresses()].filter(({ host }) => !ON_THIS_DEVICE.test(host));
const listed = new Set(CONNECTIONS.flatMap(({ hosts }) => hosts));

it("lists every address the app can reach in the privacy overview", () => {
  const unknown = found.filter(({ host }) => !listed.has(host) && !(host in NAMED_BUT_NEVER_CONTACTED));
  expect(unknown, "Neue Adresse: in connections.ts und docs/product/privacy.md eintragen").toEqual([]);
});

it("keeps no address that the code no longer has", () => {
  const known = new Set(found.map(({ host }) => host));
  expect([...listed, ...Object.keys(NAMED_BUT_NEVER_CONTACTED)].filter((host) => !known.has(host))).toEqual([]);
});

it("names every listed address and connection in the long version", () => {
  const text = readFileSync(join(ROOT, "docs/product/privacy.md"), "utf8");
  expect([...listed].filter((host) => !text.includes(`\`${host}\``))).toEqual([]);
  expect(CONNECTIONS.filter(({ title }) => !text.includes(`**${title}**`)).map(({ title }) => title)).toEqual([]);
});

it("keeps the browser engine on Windows from contacting Microsoft on its own", () => {
  const args = windowsConfig.app.windows.map((window) => window.additionalBrowserArgs);
  for (const list of args) for (const wanted of ["--disable-background-networking", "--disable-component-update", "msSmartScreenProtection"]) expect(list).toContain(wanted);
});

it("stays short and links only to settings that exist", () => {
  expect(PRIVACY_SUMMARY.length).toBeLessThanOrEqual(5);
  for (const { setting } of CONNECTIONS) if (setting) expect(SETTINGS[setting]).toBeTruthy();
});
