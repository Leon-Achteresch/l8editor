import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useCompositionSettings } from "./use-composition-settings";

const comp = { id: 7, name: "Intro", width: 1920, height: 1080, duration: 5, frameRate: 30, layers: [] };

it("submits a draft only once while a previous save is pending", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { result } = renderHook(() => useCompositionSettings({ comp, busy: false, execute }));
  act(() => result.current.change("name", "Renamed"));
  let first: Promise<boolean> | undefined;
  act(() => { first = result.current.save(); void result.current.save(); });
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.settings", { comp: 7, name: "Renamed" });
  await act(async () => { finish(true); await first; });
});

it("does not submit while busy and ignores a failed save from a previous composition", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { result, rerender } = renderHook((props) => useCompositionSettings(props), { initialProps: { comp, busy: true, execute } });
  act(() => result.current.change("name", "Renamed"));
  await act(async () => { void result.current.save(); });
  expect(execute).not.toHaveBeenCalled();
  rerender({ comp, busy: false, execute });
  let saving: Promise<boolean> | undefined;
  act(() => { saving = result.current.save(); });
  rerender({ comp: { ...comp, id: 8, name: "Other" }, busy: false, execute });
  await act(async () => { finish(false); await saving; });
  expect(result.current.error).toBeNull();
  expect(result.current.draft.name).toBe("Other");
});


it("ignores an old failure after returning to the same composition", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { result, rerender } = renderHook((props) => useCompositionSettings(props), { initialProps: { comp, busy: false, execute } });
  act(() => result.current.change("name", "Renamed"));
  act(() => { void result.current.save(); });
  rerender({ comp: { ...comp, id: 8, name: "Other" }, busy: false, execute });
  rerender({ comp, busy: false, execute });
  await act(async () => finish(false));
  expect(result.current.error).toBeNull();
  expect(result.current.draft.name).toBe("Intro");
});


it("discards a draft when another composition has identical settings", () => {
  const execute = vi.fn().mockResolvedValue(true);
  const { result, rerender } = renderHook((props) => useCompositionSettings(props), { initialProps: { comp, busy: false, execute } });
  act(() => result.current.change("name", "Old draft"));
  rerender({ comp: { ...comp, id: 8 }, busy: false, execute });
  expect(result.current.draft.name).toBe(comp.name);
  expect(result.current.dirty).toBe(false);
});
