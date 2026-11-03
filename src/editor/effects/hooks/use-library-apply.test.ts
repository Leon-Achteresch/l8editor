import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useLibraryApply } from "./use-library-apply";
import type { LibraryApplyContext, LibraryEntry } from "../types/effect-library";

const entry: LibraryEntry = { id: "ec.color.tint", key: "effect:ec.color.tint", name: "Tint", category: "Color", kind: "effect" };
function options(): LibraryApplyContext {
  return { context: { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: vi.fn().mockResolvedValue(true) }, tree: null, onApplied: vi.fn() };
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
