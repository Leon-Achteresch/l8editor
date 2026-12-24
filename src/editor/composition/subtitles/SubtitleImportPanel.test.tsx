import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { SubtitleImportPanel } from "./SubtitleImportPanel";
import { engineCall } from "../../lib/engine";
import fixture from "./test/srt-preview.json";
import type { SubtitleImportProps } from "./types/subtitle-import";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn().mockResolvedValue([]) }));
const base: SubtitleImportProps = { comp: { id: 1, name: "Intro", frameRate: 25, duration: 3 }, generation: 1, revision: 14, busy: false, execute: async () => true };
const text = "1\n00:00:00,010 --> 00:00:01,010\nHallo 🌿\nZweite Zeile\n\n2\n00:00:01,040 --> 00:00:02,000\n$1.layer";
beforeEach(() => { vi.mocked(engineCall).mockReset().mockResolvedValue(fixture); });
function choose(label: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Untertitelanimation" }), { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("option", { name: label }));
}
function setup(selectNone = true) {
  const execute = vi.fn().mockResolvedValue(true);
  const view = render(<SubtitleImportPanel {...base} execute={execute} />);
  fireEvent.click(screen.getByRole("button", { name: "Untertitel importieren" }));
  if (selectNone) choose("Ohne Animation");
  return { ...view, execute, change: (props: Partial<SubtitleImportProps>) => view.rerender(<SubtitleImportPanel {...base} {...props} execute={execute} />) };
}
async function preview() {
  fireEvent.change(screen.getByRole("textbox", { name: "SRT-Text" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Vorschau prüfen" }));
  await screen.findByRole("list", { name: "Geprüfte Untertitel" });
}
function confirm() { fireEvent.click(screen.getByRole("checkbox", { name: "Neue Textebenen in „Intro“ anlegen" })); }
function apply() { fireEvent.click(screen.getAllByRole("button", { name: "Untertitel importieren" })[1]); }

it("names the frame rate and length of the target in German", () => {
  const view = setup(); expect(screen.getByText(/25 Bilder\/s · 3 s lang/)).toBeTruthy();
  view.change({ comp: { ...base.comp, frameRate: 24_000 / 1_001, duration: 6.5 } });
  expect(screen.getByText(/23,976 Bilder\/s · 6,5 s lang/)).toBeTruthy();
});

it("previews every cue and frame-rounded interval before explicitly confirmed import", async () => {
  const view = setup(); expect(engineCall).not.toHaveBeenCalled(); expect(view.execute).not.toHaveBeenCalled();
  await preview();
  expect(screen.getByRole("list", { name: "Geprüfte Untertitel" }).children).toHaveLength(2);
  expect(screen.getByText("$1.layer")).toBeTruthy();
  expect(screen.getByText(/In der Datei: 0,01 s/)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "Untertitel importieren" })[1]).toHaveProperty("disabled", true);
  expect(screen.getByText("Setz zuerst das Häkchen.")).toBeTruthy();
  confirm(); expect(screen.queryByText("Setz zuerst das Häkchen.")).toBeNull(); apply();
  await waitFor(() => expect(view.execute).toHaveBeenCalledExactlyOnceWith("text.importSrt", { comp: 1, text, expectedPreview: fixture, confirmImport: true }));
  await screen.findByText("2 Textebenen importiert.");
  expect(screen.queryByRole("checkbox")).toBeNull();
});
it("invalidates consent on input edit and discards without changing the project", async () => {
  const view = setup(); await preview(); confirm();
  fireEvent.change(screen.getByRole("textbox", { name: "SRT-Text" }), { target: { value: text + " changed" } });
  expect(screen.queryByRole("list")).toBeNull(); expect(screen.queryByRole("checkbox")).toBeNull();
  await preview(); confirm(); fireEvent.click(screen.getByRole("button", { name: "Vorschau verwerfen" }));
  expect(screen.queryByRole("list")).toBeNull(); expect(view.execute).not.toHaveBeenCalled();
});
it.each([{ generation: 2 }, { revision: 15 }, { comp: { ...base.comp, id: 2, name: "Other" } }])("clears all input and consent on context change %j", async props => {
  const view = setup(); await preview(); confirm(); view.change(props);
  expect(screen.queryByRole("list")).toBeNull(); expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", "");
  expect(view.execute).not.toHaveBeenCalled();
});
it("ignores a late preview from the old project", async () => {
  let resolve: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise(result => { resolve = result; }));
  const view = setup(); fireEvent.change(screen.getByRole("textbox", { name: "SRT-Text" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Vorschau prüfen" })); view.change({ generation: 2 });
  await act(async () => { resolve(fixture); });
  expect(screen.queryByRole("list")).toBeNull(); expect(screen.queryByRole("checkbox")).toBeNull();
});
it.each([{}, { ...fixture, comp: 99 }, { ...fixture, frameRate: 24 }, { ...fixture, duration: 5 }])("blocks malformed or changed native context %j", async response => {
  vi.mocked(engineCall).mockResolvedValueOnce(response); const view = setup();
  fireEvent.change(screen.getByRole("textbox", { name: "SRT-Text" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Vorschau prüfen" })); await screen.findByRole("alert");
  expect(screen.queryByRole("list")).toBeNull(); expect(view.execute).not.toHaveBeenCalled();
});
it.each([false, new Error("Stale native revision")])("clears a failed import and requires a fresh preview %j", async result => {
  const view = setup(); if (result instanceof Error) view.execute.mockRejectedValueOnce(result); else view.execute.mockResolvedValueOnce(result);
  await preview(); confirm(); apply(); await screen.findByRole("alert");
  expect(screen.queryByRole("list")).toBeNull(); expect(screen.queryByRole("checkbox")).toBeNull();
});
it("locks duplicate import clicks and ignores completion after a project switch", async () => {
  let resolve: (value: boolean) => void = () => {};
  const view = setup(); view.execute.mockImplementationOnce(() => new Promise(result => { resolve = result; }));
  await preview(); confirm(); apply(); apply(); expect(view.execute).toHaveBeenCalledTimes(1);
  view.change({ generation: 2 }); await act(async () => { resolve(true); });
  expect(screen.queryByText(/Textebenen importiert/)).toBeNull();
});
it("loads a bounded file and safely ignores a late file read on target change", async () => {
  const view = setup(); const file = new File(["placeholder"], "captions.srt");
  let resolve: (value: ArrayBuffer) => void = () => {};
  Object.defineProperty(file, "arrayBuffer", { value: () => new Promise<ArrayBuffer>(result => { resolve = result; }) });
  fireEvent.change(screen.getByLabelText("SRT-Datei"), { target: { files: [file] } }); view.change({ revision: 15 });
  await act(async () => { resolve(new TextEncoder().encode(text).buffer); });
  expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", "");
  fireEvent.change(screen.getByLabelText("SRT-Datei"), { target: { files: [] } });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("loads actual file contents, validates them only on demand and reports file read errors", async () => {
  const view = setup(); const file = new File([text], "captions.srt");
  Object.defineProperty(file, "arrayBuffer", { value: async () => new TextEncoder().encode(text).buffer });
  fireEvent.change(screen.getByLabelText("SRT-Datei"), { target: { files: [file] } });
  await waitFor(() => expect(screen.getByRole("textbox", { name: "SRT-Text" })).toHaveProperty("value", text));
  expect(engineCall).not.toHaveBeenCalled(); expect(view.execute).not.toHaveBeenCalled();
  await preview(); confirm();
  const broken = new File(["x"], "broken.srt");
  Object.defineProperty(broken, "arrayBuffer", { value: async () => { throw new Error("Read failed"); } });
  fireEvent.change(screen.getByLabelText("SRT-Datei"), { target: { files: [broken] } });
  await screen.findByRole("alert"); expect(screen.queryByRole("checkbox")).toBeNull(); expect(view.execute).not.toHaveBeenCalled();
});

function animated(preset: "typewriter" | "fadeUpCharacters") {
  return { ...fixture, animation: preset, cues: fixture.cues.map(cue => ({ ...cue,
    animationEnd: cue.start + Math.floor(Math.round((cue.end - cue.start) * fixture.frameRate) / 2) / fixture.frameRate,
  })) };
}
it("requires a conscious choice even for no animation", async () => {
  const view = setup(false);
  const hint = () => document.getElementById(screen.getByRole("button", { name: "Vorschau prüfen" }).getAttribute("aria-describedby") ?? "")?.textContent;
  expect(hint()).toContain("SRT-Datei");
  fireEvent.change(screen.getByRole("textbox", { name: "SRT-Text" }), { target: { value: text } });
  expect(screen.getByRole("button", { name: "Vorschau prüfen" })).toHaveProperty("disabled", true);
  expect(hint()).toContain("„Ohne Animation“");
  expect(view.execute).not.toHaveBeenCalled(); expect(engineCall).not.toHaveBeenCalled();
  choose("Ohne Animation");
  expect(hint()).toBeUndefined();
  expect(screen.getByRole("button", { name: "Vorschau prüfen" })).toHaveProperty("disabled", false);
});
it.each([["typewriter", "Schreibmaschine"], ["fadeUpCharacters", "Zeichen einblenden"]] as const)("previews the actual cue times and imports the explicitly chosen preset %s", async (preset, label) => {
  const view = setup(); choose(label); const plan = animated(preset); vi.mocked(engineCall).mockResolvedValueOnce(plan);
  await preview();
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("text.srtPreview", { comp: 1, text, animation: preset });
  expect(screen.getByText("Vollständig sichtbar ab 0,48 s")).toBeTruthy();
  expect(screen.getByText("Vollständig sichtbar ab 1,52 s")).toBeTruthy();
  confirm(); apply();
  await waitFor(() => expect(view.execute).toHaveBeenCalledExactlyOnceWith("text.importSrt", { comp: 1, text, animation: preset, expectedPreview: plan, confirmImport: true }));
});
it("discards the plan and consent when changing presets or returning to no animation", async () => {
  const view = setup(); await preview(); confirm(); choose("Schreibmaschine");
  expect(screen.queryByRole("list")).toBeNull(); expect(screen.queryByRole("checkbox")).toBeNull();
  vi.mocked(engineCall).mockResolvedValueOnce(animated("typewriter")); await preview(); confirm(); choose("Ohne Animation");
  expect(screen.queryByRole("list")).toBeNull(); expect(view.execute).not.toHaveBeenCalled();
  await preview(); confirm(); apply();
  expect(view.execute).toHaveBeenCalledExactlyOnceWith("text.importSrt", { comp: 1, text, expectedPreview: fixture, confirmImport: true });
});
it("does not accept an old preset plan and disables selection during native work", async () => {
  const view = setup(); choose("Schreibmaschine"); await previewWithoutWaiting();
  await screen.findByRole("alert"); expect(screen.queryByRole("list")).toBeNull(); expect(view.execute).not.toHaveBeenCalled();
  let resolve: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise(result => { resolve = result; }));
  fireEvent.click(screen.getByRole("button", { name: "Vorschau prüfen" }));
  expect(screen.getByRole("combobox", { name: "Untertitelanimation" })).toHaveProperty("disabled", true);
  view.change({ generation: 2 }); await act(async () => resolve(animated("typewriter")));
  expect(screen.queryByRole("list")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Untertitelanimation" }).textContent).toContain("Animation wählen");
});
async function previewWithoutWaiting() {
  fireEvent.change(screen.getByRole("textbox", { name: "SRT-Text" }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Vorschau prüfen" }));
}
