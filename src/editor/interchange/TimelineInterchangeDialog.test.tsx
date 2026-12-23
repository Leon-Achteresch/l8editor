import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { beforeEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { TimelineInterchangeDialog } from "./TimelineInterchangeDialog";
import type { TimelineInterchangeMode } from "./types/timeline-interchange";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn(), open: vi.fn(), save: vi.fn() }));
vi.mock("../lib/engine", () => ({ engineCall: mocks.engineCall }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.open, save: mocks.save }));

const comp = { id: 7, name: "Main", width: 640, height: 360, duration: 6, frameRate: 25, layers: [] };

beforeEach(() => {
  mocks.engineCall.mockReset();
  mocks.open.mockReset();
  mocks.save.mockReset();
});

function setup(mode: TimelineInterchangeMode) {
  const execute = vi.fn().mockResolvedValue(true);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <LazyMotion features={domAnimation}>
        <TimelineInterchangeDialog mode={mode} open onOpenChange={vi.fn()} comp={comp} generation={1} execute={execute} />
      </LazyMotion>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), execute };
}

it("exports the composition and reports the layers that were left out", async () => {
  mocks.save.mockResolvedValue("/out/Main.otio");
  mocks.engineCall.mockResolvedValue({ path: "/out/Main.otio", clips: 3, prerendered: [], warnings: ['layer "Title" was left out (text)'] });
  const { user } = setup("export");
  await user.click(screen.getByRole("button", { name: "Exportieren …" }));
  expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "Main.otio" }));
  expect(mocks.engineCall).toHaveBeenCalledWith("file.exportTimeline", { comp: 7, path: "/out/Main.otio", format: "otio", prerender: "none" });
  const left = await screen.findByRole("region", { name: "Nicht übertragen" });
  expect(within(left).getByText('layer "Title" was left out (text)')).toBeTruthy();
  expect(screen.getByText("3 Clips")).toBeTruthy();
});

it("does nothing when the save dialog is cancelled", async () => {
  mocks.save.mockResolvedValue(null);
  const { user } = setup("export");
  await user.click(screen.getByRole("button", { name: "Exportieren …" }));
  expect(mocks.engineCall).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Exportieren …" })).toHaveProperty("disabled", false);
});

it("imports a timeline, refreshes the editor and lists missing media", async () => {
  mocks.open.mockResolvedValue("/cuts/Main.fcpxml");
  const folder = String.raw`\\nas\clips`;
  mocks.engineCall.mockImplementation((command: string) => Promise.resolve(command === "footage.missing"
    ? { missing: [{ item: 5, name: "b.mov", path: "/media/b.mov", network: null }, { item: 6, name: "c.mov", path: `${folder}\\c.mov`, network: folder }] }
    : { comps: [3, 4], missing: ["/media/b.mov", `${folder}\\c.mov`], warnings: [] }));
  const { user, execute } = setup("import");
  await user.click(screen.getByRole("button", { name: "Datei wählen …" }));
  expect(mocks.engineCall).toHaveBeenCalledWith("file.importTimeline", { path: "/cuts/Main.fcpxml" });
  expect(execute).toHaveBeenCalledWith("project.summary");
  expect(await screen.findByText("2 Kompositionen importiert.")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "Fehlende Medien" })).getByText("/media/b.mov")).toBeTruthy();
  expect(await screen.findByRole("button", { name: `Ordner zulassen: ${folder}` })).toBeTruthy();
});

it("shows the engine error and keeps the dialog usable", async () => {
  mocks.open.mockResolvedValue("/cuts/broken.edl");
  mocks.engineCall.mockRejectedValue(new Error("not a timeline document"));
  const { user } = setup("import");
  await user.click(screen.getByRole("button", { name: "Datei wählen …" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "not a timeline document");
  expect(screen.getByRole("button", { name: "Datei wählen …" })).toHaveProperty("disabled", false);
});
