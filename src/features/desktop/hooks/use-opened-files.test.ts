import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { dispatchDesktopCommand } from "../lib/editor-commands";
import { useOpenedFiles } from "./use-opened-files";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("../lib/editor-commands", () => ({ dispatchDesktopCommand: vi.fn() }));

const unlisten = vi.fn();

beforeEach(() => {
  vi.mocked(invoke).mockReset().mockResolvedValue([]);
  vi.mocked(listen).mockReset().mockResolvedValue(unlisten);
  vi.mocked(dispatchDesktopCommand).mockReset();
  unlisten.mockReset();
});

it("opens the file the app was started with and files opened later", async () => {
  vi.mocked(invoke).mockResolvedValueOnce(["/Start.l8pack"]);
  const { unmount } = renderHook(() => useOpenedFiles(true));
  await waitFor(() => expect(dispatchDesktopCommand).toHaveBeenCalledExactlyOnceWith("file.open", { path: "/Start.l8pack" }));
  vi.mocked(invoke).mockResolvedValueOnce(["/a.l8pack", "/b.l8pack"]);
  const callback = vi.mocked(listen).mock.calls[0][1];
  await act(async () => { callback({ event: "desktop:opened", id: 1, payload: null }); });
  expect(vi.mocked(dispatchDesktopCommand).mock.calls.slice(1)).toEqual([["file.open", { path: "/a.l8pack" }], ["file.open", { path: "/b.l8pack" }]]);
  unmount();
  expect(unlisten).toHaveBeenCalledOnce();
});

it("waits for a session and does nothing without files", async () => {
  const { rerender } = renderHook(({ active }) => useOpenedFiles(active), { initialProps: { active: false } });
  expect(listen).not.toHaveBeenCalled();
  rerender({ active: true });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("handover_opened"));
  expect(dispatchDesktopCommand).not.toHaveBeenCalled();
});
