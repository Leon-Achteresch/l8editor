import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { usePropertyDraft } from "./use-property-draft";
import type { PropertyContext } from "../types/properties";

const property = { uid: 3, path: "transform/opacity", name: "Opacity", type: "scalar", value: 50, keys: [] };
const context: PropertyContext = { comp: 1, layer: 2, time: 0, frameRate: 30, duration: 5, start: 0, stretch: 100, busy: false, execute: vi.fn() };

it("distinguishes invalid input from a rejected engine write", async () => {
  const execute = vi.fn().mockRejectedValue(new Error("Verbindung unterbrochen"));
  const { result } = renderHook(() => usePropertyDraft(property, { ...context, execute }));
  await act(async () => { expect(await result.current.save(false, "64")).toBe(false); });
  expect(result.current.error).toBe("Verbindung unterbrochen");
  await act(async () => { expect(await result.current.save(false, "-")).toBe(false); });
  expect(result.current.error).toContain("Ungültiger Wert");
  expect(execute).toHaveBeenCalledOnce();
});

it("does not show a delayed error after seeking to a different value", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const view = renderHook(({ time }) => usePropertyDraft(property, { ...context, time, execute }), { initialProps: { time: 0 } });
  let save: Promise<boolean> = Promise.resolve(false);
  act(() => { save = view.result.current.save(false, "64"); });
  view.rerender({ time: 1 });
  await act(async () => { finish(false); await save; });
  expect(view.result.current.error).toBeNull();
  expect(view.result.current.draft).toBe("50");
});

it("does not revive an old write failure after returning to the same playhead", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const view = renderHook(({ time }) => usePropertyDraft(property, { ...context, time, execute }), { initialProps: { time: 0 } });
  let save: Promise<boolean> = Promise.resolve(false);
  act(() => { save = view.result.current.save(false, "64"); });
  view.rerender({ time: 1 }); view.rerender({ time: 0 });
  await act(async () => { finish(false); await save; });
  expect(view.result.current.error).toBeNull();
});
