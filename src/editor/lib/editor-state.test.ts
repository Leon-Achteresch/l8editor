import { expect, it, vi } from "vitest";
import { editorStateSchema } from "./editor-state";

const state = { snapshot: { project: { path: "/first.ecproj", dirty: false, time: 0, selectedLayers: [], items: [] }, comp: null, layer: null }, commands: [] };
const report = { path: "/first.ecproj", savedBy: "0.19.0", repaired: ["Intro: size 0 × 36 px → 1 × 36 px"], newerVersion: false };

it("preserves native opening metadata without inventing a version for legacy projects", () => {
  expect(editorStateSchema.parse({ ...state, projectOpenReport: report }).projectOpenReport).toEqual(report);
  const legacy = { ...report, savedBy: null, repaired: [] };
  expect(editorStateSchema.parse({ ...state, projectOpenReport: legacy }).projectOpenReport).toEqual(legacy);
  expect(editorStateSchema.parse(state).projectOpenReport).toBeUndefined();
});

it("rejects malformed opening metadata and reports for a different project", () => {
  for (const invalid of [
    { ...report, path: "/previous.ecproj" }, { ...report, path: "" },
    { ...report, savedBy: 19 }, { ...report, repaired: [42] },
    { ...report, newerVersion: "true" }, { ...report, newerVersion: undefined },
    { ...report, savedBy: null, newerVersion: true },
  ]) {
    expect(editorStateSchema.safeParse({ ...state, projectOpenReport: invalid }).success).toBe(false);
  }
});


it("validates successful Lottie output metadata and preserves complete warning text", () => {
  const result = { path: "/exports/intro.json", bytes: 123, warnings: ["Titel: Brand: per-character fonts use the base font"] };
  expect(editorStateSchema.parse({ ...state, lottieExportResult: result }).lottieExportResult).toEqual(result);
  expect(editorStateSchema.parse({ ...state, lottieExportResult: { ...result, warnings: [] } }).lottieExportResult?.warnings).toEqual([]);
  for (const invalid of [
    { ...result, path: "" }, { ...result, path: null }, { ...result, bytes: -1 },
    { ...result, bytes: 0.5 }, { ...result, bytes: Number.MAX_SAFE_INTEGER + 1 },
    { ...result, warnings: [42] }, { ...result, warnings: undefined },
  ]) expect(editorStateSchema.safeParse({ ...state, lottieExportResult: invalid }).success).toBe(false);
});

it("names the properties of a selected layer in German from the very first state", async () => {
  vi.resetModules();
  const { propertyTexts } = await import("../inspector/lib/property-texts");
  const { readEditorState } = await import("./editor-state");
  expect(propertyTexts()).toBeNull();
  const opacity = { uid: 3, path: "transform/opacity", name: "Opacity", type: "scalar", value: 100, keys: [] };
  const knee = { uid: 6, path: "effects/#1/knee", name: "Knee (dB)", type: "scalar", value: 6, keys: [] };
  const effects = { uid: 4, path: "effects", name: "Effects", children: [{ uid: 5, path: "effects/#1", name: "Compressor", children: [knee] }] };
  const layer = { properties: { uid: 1, path: "", name: "Titel", children: [{ uid: 2, path: "transform", name: "Transform", children: [opacity] }, effects] } };
  const read = await readEditorState({ ...state, snapshot: { ...state.snapshot, layer } });
  expect(JSON.stringify(read.snapshot.layer)).toContain("Deckkraft");
  expect(JSON.stringify(read.snapshot.layer)).toContain("Knick (dB)");
});

it("does not load the labels as long as no layer is selected", async () => {
  vi.resetModules();
  const { propertyTexts } = await import("../inspector/lib/property-texts");
  const { readEditorState } = await import("./editor-state");
  await readEditorState(state);
  expect(propertyTexts()).toBeNull();
});
