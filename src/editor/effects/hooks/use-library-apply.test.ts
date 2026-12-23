import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { engineCall } from "../../lib/engine";
import { useLibraryApply } from "./use-library-apply";
import type { LibraryApplyContext, LibraryEntry } from "../types/effect-library";
import type { LibraryStage } from "../types/effects-panel";

vi.mock("../../lib/engine", async (original) => ({ ...await original<typeof import("../../lib/engine")>(), engineCall: vi.fn() }));

const entry: LibraryEntry = { id: "ec.color.tint", key: "effect:ec.color.tint", name: "Tint", category: "Color", kind: "effect" };
function options(): LibraryApplyContext {
  return { context: { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: vi.fn().mockResolvedValue(true) }, onApplied: vi.fn() };
}

it("does not revive completed feedback after an A/B/A layer switch", async () => {
  const initial = options();
  const { result, rerender } = renderHook(useLibraryApply, { initialProps: initial });
  await act(async () => { await result.current.apply(entry); });
  expect(result.current.message).toContain("Tint hinzugefügt");
  rerender({ ...initial, context: initial.context && { ...initial.context, layer: 3 } });
  expect(result.current.message).toBeNull();
  rerender(initial);
  expect(result.current.message).toBeNull();
});

it.each([true, false])("ignores a late result for a previous context instance: %s", async (success) => {
  let finish: (value: boolean) => void = () => {};
  const initial = options();
  if (!initial.context) throw new Error("Missing fixture context");
  initial.context.execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { result, rerender } = renderHook(useLibraryApply, { initialProps: initial });
  let applying: Promise<void> | undefined;
  act(() => { applying = result.current.apply(entry); });
  rerender({ ...initial, context: { ...initial.context, layer: 3 } });
  rerender(initial);
  await act(async () => { finish(success); await applying; });
  expect(result.current.message).toBeNull();
  expect(result.current.error).toBeNull();
  expect(result.current.pending).toBe(false);
  expect(initial.onApplied).toHaveBeenCalledTimes(success ? 1 : 0);
});

it("keeps a late rejection out of the replacement composition", async () => {
  let fail: (cause: unknown) => void = () => {};
  const initial = options();
  if (!initial.context) throw new Error("Missing fixture context");
  initial.context.execute = vi.fn(() => new Promise<boolean>((_resolve, reject) => { fail = reject; }));
  const { result, rerender } = renderHook(useLibraryApply, { initialProps: initial });
  let applying: Promise<void> | undefined;
  act(() => { applying = result.current.apply(entry); });
  rerender({ ...initial, context: { ...initial.context, comp: 4 } });
  await act(async () => { fail(new Error("Late failure")); await applying; });
  expect(result.current.error).toBeNull();
  expect(initial.onApplied).not.toHaveBeenCalled();
});

it("remembers the state of the layer an entry is dropped on, not of the one selected before", async () => {
  vi.mocked(engineCall).mockResolvedValue({ properties: { path: "", uid: 1, name: "Bild", children: [{ path: "effects", uid: 50, name: "Effects", children: [] }] } });
  const stage: LibraryStage = { projectGeneration: 1, comp: 1, width: 100, height: 100, busy: false, layers: [], selected: [2], viewer: [], highestUid: () => 9, execute: async () => true };
  const onApplied = vi.fn();
  const { result, rerender } = renderHook(useLibraryApply, { initialProps: { context: null, stage, onApplied } });
  stage.execute = async (command) => { if (command === "layer.select") rerender({ context: null, stage: { ...stage, selected: [3] }, onApplied }); return true; };
  rerender({ context: null, stage: { ...stage }, onApplied });
  void result.current.apply(entry, { layers: [3] });
  await waitFor(() => expect(result.current).toMatchObject({ message: "Tint hinzugefügt.", addedAfter: 50 }));
  expect(engineCall).toHaveBeenCalledWith("layer.tree", { comp: 1, layer: 3 });
});
