import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, domAnimation } from "motion/react";
import { expect, it, vi } from "vitest";
import { ExportDialog } from "./ExportDialog";
import { DEFAULT_EXPORT_OPTIONS } from "./lib/export-settings";
import { EXPORT_PRESETS, presetBitrate, presetFormatHint, presetOptions } from "./lib/export-presets";
import { engineCall } from "../lib/engine";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));

const comp = { id: 1, name: "Film", width: 1920, height: 1080, duration: 5, frameRate: 30, layers: [] };
const item = (id: number, name: string, size: [number, number]) => ({ id, name, type: "Composition", duration: 5, size, frameRate: 60 });

function setup(items = [item(1, "Film", [1920, 1080]), item(2, "Film 9x16", [1080, 1920]), item(3, "Film 1x1", [1080, 1080])]) {
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const execute = vi.fn().mockResolvedValue(true);
  render(<LazyMotion features={domAnimation}><QueryClientProvider client={new QueryClient()}>
    <ExportDialog open onOpenChange={vi.fn()} project={{ path: null, dirty: false, time: 0, selectedLayers: [], items }} comp={comp} busy={false} execute={execute} />
  </QueryClientProvider></LazyMotion>);
  fireEvent.change(screen.getByRole("textbox", { name: "Export Zielordner" }), { target: { value: "/out" } });
  return { execute, user: userEvent.setup() };
}

async function choosePreset(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("combobox", { name: "Export Vorlage" }));
  await user.click(screen.getByRole("option", { name }));
}

it("uses the platform's recommended data rate for size and frame rate", () => {
  const youtube = (width: number, height: number, frameRate: number) => presetBitrate("youtube", { width, height, frameRate });
  expect([youtube(1280, 720, 25), youtube(1920, 1080, 30), youtube(1920, 1080, 59.94), youtube(2560, 1440, 24), youtube(3840, 2160, 60)]).toEqual([6500, 12000, 18000, 20000, 68000]);
  expect(presetBitrate("tiktok", { width: 1080, height: 1920, frameRate: 60 })).toBe(15000);
  expect(presetBitrate("messenger", { width: 640, height: 360, frameRate: 30 })).toBe(1000);
  expect(presetOptions("youtube", { ...DEFAULT_EXPORT_OPTIONS, resolution: "half", timeSpan: "workArea" }, null)).toMatchObject({ resolution: "full", timeSpan: "workArea", bitrate: "12000" });
});

it("warns only when the format does not fit the platform", () => {
  const instagram = EXPORT_PRESETS.find((preset) => preset.id === "instagram");
  expect(presetFormatHint(instagram, { width: 1080, height: 1350, frameRate: 30 })).toBeNull();
  expect(presetFormatHint(instagram, { width: 1920, height: 1080, frameRate: 30 })).toContain("4:5 oder 1:1");
  expect(presetFormatHint(undefined, { width: 1, height: 1, frameRate: 30 })).toBeNull();
});

it("applies a preset, hints at a wrong format and falls back to own settings after a change", async () => {
  const { user } = setup();
  await choosePreset(user, "TikTok");
  expect(screen.getByText(/TikTok zeigt 9:16/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /^GIF/ }));
  expect(screen.getByRole("combobox", { name: "Export Vorlage" }).textContent).toBe("Eigene Einstellungen");
  expect(screen.queryByText(/TikTok zeigt/)).toBeNull();
});

it("exports several compositions with one click", async () => {
  const { user, execute } = setup();
  await choosePreset(user, "YouTube");
  await user.click(screen.getByRole("button", { name: "Weitere Kompositionen" }));
  await user.click(await screen.findByRole("checkbox", { name: "Film 9x16" }));
  await user.click(screen.getByRole("checkbox", { name: "Film 1x1" }));
  const start = screen.getByRole("button", { name: "3 Dateien exportieren" });
  await waitFor(() => expect(start).toHaveProperty("disabled", false));
  await user.click(start);
  const [command, params] = execute.mock.calls[0];
  expect(command).toBe("renderQueue.export");
  expect(params.jobs.map((job: { comp: number; outputs: { output: string; bitrate: number }[] }) => [job.comp, job.outputs[0].output, job.outputs[0].bitrate])).toEqual([
    [1, "/out/Film_h264.mp4", 12000], [2, "/out/Film 9x16_h264.mp4", 18000], [3, "/out/Film 1x1_h264.mp4", 18000],
  ]);
});

it("refuses compositions that would write the same file", async () => {
  const { user, execute } = setup([item(1, "Film", [1920, 1080]), item(2, "FILM", [1080, 1920])]);
  await user.click(screen.getByRole("button", { name: "Weitere Kompositionen" }));
  await user.click(await screen.findByRole("checkbox", { name: "FILM" }));
  expect(screen.getByRole("alert").textContent).toContain("„film“");
  expect(screen.getByRole("button", { name: "2 Dateien exportieren" })).toHaveProperty("disabled", true);
  expect(execute).not.toHaveBeenCalled();
});
