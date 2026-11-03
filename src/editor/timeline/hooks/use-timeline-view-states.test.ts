import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useTimelineViewStates } from "./use-timeline-view-states";
import type { Snapshot } from "../../types/editor";

const snapshot: Snapshot = {
  project: { path: "/tmp/first.ecproj", dirty: false, time: 0, selectedLayers: [], items: [{ id: 1, name: "Main", type: "Composition" }] },
  comp: null, layer: null, viewer: [],
};

it("keeps the same cache through first save, Save As and ordinary project edits", () => {
  const { result, rerender } = renderHook(({ state, generation }) => useTimelineViewStates(state, generation), { initialProps: { state: snapshot, generation: 2 } });
  const cache = result.current.states;
  act(() => { cache.set(1, { layerZoom: 4, search: "Title", expanded: { "1": true } }); });
  for (const path of [null, "/tmp/first.ecproj", "/tmp/copy.ecproj"]) {
    rerender({ state: { ...snapshot, project: { ...snapshot.project, path } }, generation: 2 });
    expect(result.current.states).toBe(cache);
    expect(result.current.states.get(1)?.layerZoom).toBe(4);
  }
});

it("isolates actual project replacements even with identical paths and item IDs", () => {
  const { result, rerender } = renderHook(({ generation }) => useTimelineViewStates(snapshot, generation), { initialProps: { generation: 2 } });
  const cache = result.current.states;
  act(() => { cache.set(1, { search: "old project" }); });
  rerender({ generation: 3 });
  expect(result.current.states).not.toBe(cache);
  expect(result.current.states.size).toBe(0);
  expect(result.current.generation).toBe(3);
});

it("prunes deleted compositions while retaining a temporarily active composition", () => {
  const active = { id: 1, name: "Main", width: 640, height: 360, duration: 5, frameRate: 30, layers: [] };
  const { result, rerender } = renderHook(({ state }) => useTimelineViewStates(state, 1), { initialProps: { state: { ...snapshot, comp: active } } });
  act(() => { result.current.states.set(1, { layerZoom: 3 }); result.current.states.set(2, { layerZoom: 5 }); });
  rerender({ state: { ...snapshot, comp: active, project: { ...snapshot.project, items: [] } } });
  expect([...result.current.states.keys()]).toEqual([1]);
});
