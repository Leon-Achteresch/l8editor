import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { ExportActivity } from "./ExportActivity";

const mocks = vi.hoisted(() => ({ load: vi.fn(), success: vi.fn(), error: vi.fn(), invoke: vi.fn() }));
vi.mock("../timeline/lib/render-queue", () => ({ loadRenderQueue: mocks.load }));
vi.mock("@/lib/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

const item = { id: 4, compName: "Film", statusLabel: "Export abgeschlossen", status: "Done", outputPath: "C:/v/Film.mp4", keptOutputs: [] };
const old = [{ ...item, id: 1, status: "Failed", failure: "disk full" }, { ...item, id: 2, status: "UserStopped" }, { ...item, id: 3, outputPath: "C:/alt/Alt.mp4" }];
const client = new QueryClient();
const show = (dialogOpen: boolean) => render(<QueryClientProvider client={client}><ExportActivity dialogOpen={dialogOpen} /></QueryClientProvider>);

beforeEach(() => {
  client.clear();
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.invoke.mockResolvedValue(undefined);
  useExportActivityStore.getState().start(3);
});

it("shows the progress while the dialog is closed and offers the folder at the end", async () => {
  mocks.load.mockResolvedValue({ rendering: true, items: [item], progress: { done: 53, total: 100, elapsed: 1, remaining: 1 } });
  show(false);
  expect(await screen.findByText("Export 53 %")).toBeTruthy();
  mocks.load.mockRejectedValue(new Error("busy"));
  await act(() => client.invalidateQueries());
  expect(useExportActivityStore.getState().running).toBe(true);
  mocks.load.mockResolvedValue({ rendering: false, items: [...old, item] });
  await act(() => client.invalidateQueries());
  await waitFor(() => expect(mocks.success).toHaveBeenCalledOnce());
  expect(useExportActivityStore.getState().running).toBe(false);
  mocks.success.mock.calls[0][1].action.onClick();
  expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith("open_export", { path: "C:/v/Film.mp4", folder: true });
});

it.each([
  ["stays quiet when the dialog shows the result", true, item, 0, 0],
  ["reports a failure", false, { ...item, status: "Failed", failure: "disk full" }, 0, 1],
  ["stays quiet after a stop", false, { ...item, status: "UserStopped" }, 0, 0],
])("%s", async (_, dialogOpen, done, successes, errors) => {
  mocks.load.mockResolvedValue({ rendering: false, items: [...old, done] });
  show(dialogOpen);
  await waitFor(() => expect(useExportActivityStore.getState().running).toBe(false));
  expect(mocks.success).toHaveBeenCalledTimes(successes);
  expect(mocks.error).toHaveBeenCalledTimes(errors);
});
