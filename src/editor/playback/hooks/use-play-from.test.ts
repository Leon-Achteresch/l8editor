import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { usePlayFrom } from "./use-play-from";

it("moves the playhead first and starts once the editor is idle again", async () => {
  const onToggle = vi.fn();
  const execute = vi.fn().mockResolvedValue(true);
  const idle = { playing: false, execute, onToggle };
  const { result, rerender } = renderHook(usePlayFrom, { initialProps: { busy: true, ...idle } });
  await act(() => result.current(1.5));
  expect(execute).toHaveBeenCalledExactlyOnceWith("time.set", { time: 1.5 });
  expect(onToggle).not.toHaveBeenCalled();
  rerender({ busy: false, ...idle });
  expect(onToggle).toHaveBeenCalledOnce();
  rerender({ busy: true, ...idle });
  rerender({ busy: false, ...idle });
  expect(onToggle).toHaveBeenCalledOnce();
});

it("does not play when the playhead could not be moved", async () => {
  const onToggle = vi.fn();
  const { result } = renderHook(usePlayFrom, { initialProps: { busy: false, playing: false, execute: vi.fn().mockResolvedValue(false), onToggle } });
  await act(() => result.current(1));
  expect(onToggle).not.toHaveBeenCalled();
});

it("stops a running playback first and starts again from the wanted time", async () => {
  const onToggle = vi.fn();
  const execute = vi.fn().mockResolvedValue(true);
  const { result, rerender } = renderHook(usePlayFrom, { initialProps: { busy: true, playing: true, execute, onToggle } });
  await act(() => result.current(2));
  expect(onToggle.mock.calls).toEqual([["stop"]]);
  rerender({ busy: false, playing: false, execute, onToggle });
  expect(onToggle.mock.calls).toEqual([["stop"], []]);
});
