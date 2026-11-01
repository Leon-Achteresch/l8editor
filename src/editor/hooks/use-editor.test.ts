import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEditor } from "./use-editor";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

it("does not display the old composition image when rendering a new composition fails", async () => {
  let current = 1;
  invoke.mockImplementation(async (_method: string, { command }: { command: string }) => {
    if (command === "l8.snapshot") return {
      project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null,
      comp: { id: current, name: `Comp ${current}`, width: 64, height: 36, duration: 5, frameRate: 30, layers: [] },
    };
    if (command === "shortcuts.list") return { preset: "Default", commands: [] };
    if (command === "command.list") return [];
    if (command === "comp.new") { current = 2; return {}; }
    if (command === "l8.frame") {
      if (current === 2) throw new Error("Render failed");
      return { src: "data:image/png;base64,frame1", time: 0 };
    }
    return {};
  });
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).toBe("data:image/png;base64,frame1"));
  await act(async () => { expect(await result.current.execute("comp.new")).toBe(false); });
  expect(result.current.snapshot?.comp?.id).toBe(2);
  expect(result.current.frame).toBeNull();
  expect(result.current.error).toBe("Render failed");
  expect(result.current.busy).toBe(false);
});

it("invalidates buffered preview content on edits while preserving it for seeking and selection", async () => {
  invoke.mockImplementation(async (_method: string, { command }: { command: string }) => {
    if (command === "l8.snapshot") return {
      project: { path: null, dirty: false, time: 0, selectedLayers: [], items: [] }, layer: null,
      comp: { id: 1, name: "Main", width: 64, height: 36, duration: 5, frameRate: 30, layers: [] },
    };
    if (command === "shortcuts.list") return { preset: "Default", commands: [] };
    if (command === "command.list") return [];
    if (command === "l8.frame") return { src: "data:image/png;base64,frame", time: 0 };
    return {};
  });
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  expect(result.current.previewRevision).toBe(0);
  for (const command of ["time.set", "layer.select", "keys.select"]) {
    await act(async () => { await result.current.execute(command); });
    expect(result.current.previewRevision).toBe(0);
  }
  await act(async () => { await result.current.execute("prop.set"); });
  expect(result.current.previewRevision).toBe(1);
  await act(async () => { await result.current.execute("edit.undo"); });
  expect(result.current.previewRevision).toBe(2);
});

it("starts and stops exports without re-rendering or discarding the preview", async () => {
  invoke.mockImplementation(
    async (_method: string, { command }: { command: string }) => {
      if (command === "l8.snapshot")
        return {
          project: {
            path: null,
            dirty: false,
            time: 0,
            selectedLayers: [],
            items: [],
          },
          layer: null,
          comp: {
            id: 1,
            name: "Main",
            width: 64,
            height: 36,
            duration: 5,
            frameRate: 30,
            layers: [],
          },
        };
      if (command === "shortcuts.list")
        return { preset: "Default", commands: [] };
      if (command === "command.list") return [];
      if (command === "l8.frame")
        return { src: "data:image/png;base64,frame", time: 0 };
      return {};
    },
  );
  const { result } = renderHook(useEditor);
  await waitFor(() => expect(result.current.frame).not.toBeNull());
  invoke.mockClear();
  for (const command of [
    "renderQueue.export",
    "renderQueue.stop",
    "renderQueue.render",
  ]) {
    await act(async () => {
      expect(await result.current.execute(command, { wait: false })).toBe(true);
    });
  }
  expect(
    invoke.mock.calls.some(([, args]) => args.command === "l8.frame"),
  ).toBe(false);
  expect(result.current.frame).toBe("data:image/png;base64,frame");
  expect(result.current.previewRevision).toBe(0);
});
