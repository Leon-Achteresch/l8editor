import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { chooseExportFolder } from "../lib/export-destination";
import { confirmReplacement } from "../lib/confirm-replacement";
import { useExport } from "./use-export";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
vi.mock("../lib/export-destination", () => ({ chooseExportFolder: vi.fn() }));
vi.mock("../lib/confirm-replacement", () => ({ confirmReplacement: vi.fn().mockResolvedValue(true) }));

function Wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
}

it("opens one folder picker and cannot start an export using the old path while choosing", async () => {
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  let finish: (value: string | null) => void = () => {};
  vi.mocked(chooseExportFolder).mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const execute = vi.fn().mockResolvedValue(true);
  const comp = { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
  const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Intro", type: "Composition", duration: 5 }] };
  const { result } = renderHook(() => useExport({ comp, project, open: true, busy: false, execute }), { wrapper: Wrapper });
  act(() => result.current.setFolder("/old"));
  let choosing: Promise<void> | undefined;
  act(() => { choosing = result.current.chooseFolder(); void result.current.chooseFolder(); });
  await act(async () => { await result.current.start(); });
  expect(chooseExportFolder).toHaveBeenCalledOnce();
  expect(execute).not.toHaveBeenCalled();
  await act(async () => { finish("/new "); await choosing; });
  expect(result.current.folder).toBe("/new ");
  await act(async () => { await result.current.start(); });
  expect(execute).toHaveBeenCalledWith("renderQueue.export", expect.objectContaining({ outputs: expect.arrayContaining([expect.objectContaining({ output: "/new /Intro_h264.mp4" })]) }));
});

it("names the file after the renamed composition until a name is typed", () => {
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const comp = { id: 1, name: "Hauptkomposition", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
  const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Hauptkomposition", type: "Composition", duration: 5 }] };
  const base = { project, open: true, busy: false, execute: vi.fn() };
  const { result, rerender } = renderHook((props) => useExport({ ...base, comp: props }), { wrapper: Wrapper, initialProps: comp });
  rerender({ ...comp, name: "Mein Reel" });
  expect(result.current.name).toBe("Mein Reel");
  act(() => result.current.setName("Sushi"));
  rerender({ ...comp, name: "Anders" });
  expect(result.current.name).toBe("Sushi");
});

it("counts only the exports in the list as it is when the dialog opens", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  const entry = { id: 1, compName: "Intro", status: "Done", statusLabel: "Done", renderSettingsSummary: "", outputModuleSummary: "", outputPath: "/out/Intro.mp4" };
  client.setQueryData(["engine", "render-queue"], { items: [entry], rendering: false });
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const onExportStarted = vi.fn();
  const comp = { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
  const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Intro", type: "Composition", duration: 5 }] };
  const { result } = renderHook(() => useExport({ comp, project, open: true, busy: false, execute: vi.fn().mockResolvedValue(true), onExportStarted }),
    { wrapper: ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  act(() => result.current.setFolder("/out"));
  await waitFor(() => expect(result.current.queue.data?.items).toEqual([]));
  await act(async () => { await result.current.start(); });
  expect(onExportStarted).toHaveBeenCalledExactlyOnceWith("/out", 0);
});

it("starts nothing when the user does not want earlier files replaced", async () => {
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  vi.mocked(confirmReplacement).mockResolvedValueOnce(false);
  const execute = vi.fn().mockResolvedValue(true);
  const onExportStarted = vi.fn();
  const comp = { id: 1, name: "Intro", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
  const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Intro", type: "Composition", duration: 5 }] };
  const { result } = renderHook(() => useExport({ comp, project, open: true, busy: false, execute, onExportStarted }), { wrapper: Wrapper });
  act(() => result.current.setFolder("/out"));
  await waitFor(() => expect(result.current.canStart).toBe(true));
  await act(async () => { await result.current.start(); });
  expect(execute).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ error: null, pending: false });
  await act(async () => { await result.current.start(); });
  const request = vi.mocked(confirmReplacement).mock.lastCall?.[0];
  expect(request).toMatchObject({ comp: 1, outputs: [{ output: "/out/Intro_h264.mp4" }] });
  expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.export", request);
  expect(onExportStarted).toHaveBeenCalledExactlyOnceWith("/out", 0);
});
