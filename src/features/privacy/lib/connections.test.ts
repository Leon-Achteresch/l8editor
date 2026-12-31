// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";
import windowsConfig from "../../../../src-tauri/tauri.windows.conf.json";
import { SETTINGS } from "@/features/settings/lib/catalogue";
import { CONNECTIONS } from "./connections";
import { PRIVACY_SUMMARY } from "./privacy-summary";

const ROOT = join(import.meta.dirname, "../../../..");
const SOURCES = ["src-tauri/src", "src-tauri/engine/crates", "src", "index.html", "scripts/lib/desktop-release-config.mjs"];
const SKIPPED_FOLDERS = new Set(["tests", "test", "test-data", "target", "node_modules", "benches", "examples", "ui-egui"]);
const TEST_FILE = /(_tests?|^tests?|^test_.*|^fake_.*)\.rs$|\.test\.tsx?$/;
const TEST_MODULE = /^#\[cfg\(test\)\]\r?\nmod \w+ \{[\s\S]*?^\}/gm;
const ADDRESS = /\b(?:https?|wss?):\/\/([^\s/"'`<>\\)?#,;]*)/g;
const DOWNLOAD_FIELD = /\burl: "/;
const ON_THIS_DEVICE = /^(localhost|127\.0\.0\.1|\[::1\]|ipc\.localhost|l8scene\.localhost|\{address\}\{path\})(:|$|\{)/;
const CSP_WITHOUT_NETWORK = /^('.*'|data:|blob:|ipc:|l8scene:|http:\/\/(?:ipc|l8scene)\.localhost)$/;
const REACHED_BY_REDIRECT = new Set(["release-assets.githubusercontent.com", "*.hf.co"]);

const NAMED_BUT_NEVER_CONTACTED: Record<string, string> = {
  "www.w3.org": "Kennung in SVG und XML",
  "spdx.org": "Text der Lizenzdatei neben einem Modell",
  "developers.google.com": "Projektseite in der Modellliste",
  "getartcraft.com": "Hilfe-Links der Engine, in l8editor ausgeblendet",
  "discord.gg": "Hilfe-Links der Engine, in l8editor ausgeblendet",
  "great-ui.com": "Urhebervermerk",
  "x.com": "Urhebervermerk",
  "www.skills.sh": "Verzeichnis von Skills, wird nur genannt; Links dorthin liest die App als Ort auf GitHub",
  "go.microsoft.com": "WebView2-Hinweis beim gescheiterten Start, öffnet auf Klick den Browser",
};

function filesIn(path: string): string[] {
  if (/\.\w+$/.test(path)) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : filesIn(join(path, entry.name));
    return /\.(rs|tsx?|m?js|json|css|html)$/.test(entry.name) && !TEST_FILE.test(entry.name) ? [join(path, entry.name)] : [];
  });
}

function addressesIn(path: string) {
  const lines = readFileSync(path, "utf8").replace(TEST_MODULE, "").split("\n");
  return lines.flatMap((line) => [...line.matchAll(ADDRESS)].map(([, host = ""]) => ({ host: host.toLowerCase(), file: relative(ROOT, path), download: DOWNLOAD_FIELD.test(line) })));
}

function cspAddresses(policy: string) {
  const sources = policy.split(";").flatMap((directive) => directive.trim().split(/\s+/).slice(1));
  return sources.filter((source) => !CSP_WITHOUT_NETWORK.test(source)).map((source) => ({ host: source.replace(/^\w+:\/\//, ""), file: "CSP", download: false }));
}

const configs = readdirSync(join(ROOT, "src-tauri")).filter((name) => /^tauri.*\.json$/.test(name)).map((name) => readFileSync(join(ROOT, "src-tauri", name), "utf8"));
const policies = configs.flatMap((config) => [...config.matchAll(/"csp":\s*"([^"]*)"/g)].map(([, policy = ""]) => policy));
const found = [...SOURCES.flatMap((source) => filesIn(join(ROOT, source))).flatMap(addressesIn), ...policies.flatMap(cspAddresses)].filter(({ host }) => !ON_THIS_DEVICE.test(host));
const listed = new Set(CONNECTIONS.flatMap(({ hosts }) => hosts));

it("lists every address the app can reach in the privacy overview", () => {
  const unknown = found.filter(({ host, download }) => !listed.has(host) && (download || !(host in NAMED_BUT_NEVER_CONTACTED)));
  expect(unknown, "Neue Adresse: in connections.ts und docs/product/privacy.md eintragen").toEqual([]);
});

it("sees open content rules and addresses put together in code", () => {
  expect(policies.length).toBeGreaterThan(0);
  expect(cspAddresses("connect-src ipc: https: *; img-src 'self' https://*.example.com wss://live.example.com").map(({ host }) => host)).toEqual(["https:", "*", "*.example.com", "live.example.com"]);
  expect([...'"https://" + host'.matchAll(ADDRESS)].map(([, host]) => host)).toEqual([""]);
});

it("keeps no address that the code no longer has", () => {
  const known = new Set(found.map(({ host }) => host));
  expect([...listed, ...Object.keys(NAMED_BUT_NEVER_CONTACTED)].filter((host) => !known.has(host) && !REACHED_BY_REDIRECT.has(host))).toEqual([]);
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
