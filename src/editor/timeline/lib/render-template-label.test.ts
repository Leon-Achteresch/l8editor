import { expect, it } from "vitest";
import templates from "../../../../src-tauri/engine/crates/project/src/render_templates.rs?raw";
import { renderTemplateLabel } from "./render-template-label";

const UNCHANGED = ["WebM (VP9 + Opus)"];

it("names every built-in template of the engine in German", () => {
  const settings = [...templates.matchAll(/RenderSettings \{\s*name: "([^"]+)"\.into\(\)/g)].map(([, name]) => name);
  const modules = [...templates.matchAll(/\bom\("([^"]+)", OutputFormat/g)].map(([, name]) => name);
  expect(settings).toHaveLength(5);
  expect(modules.length).toBeGreaterThan(12);
  expect([...settings, ...modules].filter((name) => name && renderTemplateLabel(name) === name)).toEqual(UNCHANGED);
  expect(renderTemplateLabel("H.264 - Match Render Settings - 15 Mbps")).toBe("H.264 · 15 Mbit/s");
});

it.each([
  ["Custom", "Eigene Einstellungen"],
  ["Best Settings · Half", "Beste Qualität · Halb"],
  ["H.264 · 10000 kbps", "H.264 · 10.000 kbit/s"],
  ["PNG Sequence · RGB + Alpha", "PNG-Sequenz · RGB + Alpha"],
  ["HEVC (H.265) · Main · Quality 20 · Level Auto · Key every auto", "HEVC (H.265) · Main · Qualität 20 · Level automatisch · Keyframes automatisch"],
  ["WebM (AV1 + Opus 128 kbps) · Main · 5000 kbps · Level 4.1 · Key every 60", "WebM (AV1 + Opus 128 kbit/s) · Main · 5.000 kbit/s · Level 4.1 · Keyframe alle 60 Bilder"],
])("translates the settings listed in %s", (summary, label) => expect(renderTemplateLabel(summary)).toBe(label));

it.each(["Kunde A", "Half", "Full", "My Sequence with Alpha", "Lieferung 5000 kbps", "Hohe Qualität", "Kunde · Full", "Kunde A · 5000 kbps"])("keeps the own template name %s", (name) => expect(renderTemplateLabel(name)).toBe(name));
