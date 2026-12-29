import { renderHook } from "@testing-library/react";
import { save } from "@tauri-apps/plugin-dialog";
import { toast } from "@/lib/toast";
import { beforeEach, expect, it, vi } from "vitest";
import { useFrameExport } from "./use-frame-export";

vi.mock("@tauri-apps/plugin-dialog", () => ({ save: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn() } }));

const comp = { name: "Intro", frameRate: 25 };
const execute = vi.fn();

beforeEach(() => {
  vi.mocked(save).mockReset();
  vi.mocked(toast.error).mockReset();
  execute.mockReset().mockResolvedValue(true);
});

function exportFrame(current = comp) {
  return renderHook(() => useFrameExport({ comp: current, time: 1.5, execute })).result.current();
}

it.each([
  ["/out/Intro.png", "comp.saveFrameAs"],
  ["/out/Intro.PSD", "comp.saveFrameAsPsd"],
  ["/out/Intro.exr", "comp.saveFrameAsExr"],
])("saves %s with %s at the current time", async (path, command) => {
  vi.mocked(save).mockResolvedValueOnce(path);
  expect(await exportFrame()).toBe(true);
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "Intro 00-00-01-12.png" }));
  expect(execute).toHaveBeenCalledWith(command, { path, time: 1.5 });
});

it("changes nothing when the save dialog is cancelled", async () => {
  vi.mocked(save).mockResolvedValueOnce(null);
  expect(await exportFrame()).toBe(false);
  expect(execute).not.toHaveBeenCalled();
});

it("reports a failed write through the engine result", async () => {
  vi.mocked(save).mockResolvedValueOnce("/readonly/Intro.png");
  execute.mockResolvedValueOnce(false);
  expect(await exportFrame()).toBe(false);
  expect(execute).toHaveBeenCalledOnce();
});

it("shows a message for an unsupported file type", async () => {
  vi.mocked(save).mockResolvedValueOnce("/out/Intro.jpg");
  expect(await exportFrame()).toBe(false);
  expect(toast.error).toHaveBeenCalledOnce();
  expect(execute).not.toHaveBeenCalled();
});

it("shows a message when the dialog cannot open", async () => {
  vi.mocked(save).mockRejectedValueOnce(new Error("no desktop"));
  expect(await exportFrame()).toBe(false);
  expect(toast.error).toHaveBeenCalledOnce();
});

it("does nothing without an open composition", async () => {
  expect(await renderHook(() => useFrameExport({ comp: null, time: 0, execute })).result.current()).toBe(false);
  expect(save).not.toHaveBeenCalled();
});

it("keeps the default name a valid file name", async () => {
  vi.mocked(save).mockResolvedValueOnce(null);
  await exportFrame({ name: "A/B: C", frameRate: 25 });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: "A-B- C 00-00-01-12.png" }));
});
