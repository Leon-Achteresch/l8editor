import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { expect, it, vi } from "vitest";
import { maskEditingKey, useMaskEditingStore } from "@/stores/mask-editing-store";
import type { PropertyGroup } from "../../../inspector/types/properties";
import type { CompositionCanvasProps } from "../../types/canvas";
import { useMaskTool } from "./use-mask-tool";

const shape = { vertices: [[0, 0], [9, 0], [9, 9]], in_tangents: [[0, 0], [0, 0], [0, 0]], out_tangents: [[0, 0], [0, 0], [0, 0]], closed: true };
const layerTree: PropertyGroup = { path: "", uid: 0, name: "", children: [{ path: "masks", uid: 1, name: "Masken", children: [{ path: "masks/mask", uid: 2, name: "Maske 1", children: [
  { path: "masks/mask/path", uid: 3, name: "Pfad", type: "path", value: { t: "Path", v: shape }, keys: [] },
  { path: "masks/mask/feather", uid: 4, name: "Kante", type: "vec2", value: [2, 3], keys: [] },
] }] }] };
const layer: CompositionCanvasProps["layers"][number] = { id: 7, quad: [[0, 0], [9, 0], [9, 9], [0, 9]], matrix: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], parentMatrix: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], parent: null,
  anchor: [0, 0, 0], position: [0, 0, 0], scale: [100, 100, 100], rotation: 0, separated: false, editable: true, locked: false, text: null, isText: false, space: null };
const base: CompositionCanvasProps = { comp: { id: 1, name: "Film", width: 10, height: 10, duration: 1, frameRate: 25, layers: [] }, frame: null, layers: [layer], selectedLayers: [7], time: 0, busy: false, execute: vi.fn(), layerTree };

function Host(props: Partial<CompositionCanvasProps>) {
  const canvas = useRef<HTMLDivElement>(null);
  const tool = useMaskTool({ ...base, ...props });
  return <div ref={canvas} tabIndex={-1} role="region" aria-label="Bühne" onFocus={() => canvas.current?.querySelector<HTMLElement>("[data-mask]")?.focus()}>
    {tool ? <button data-mask onClick={() => { tool.close(); canvas.current?.focus(); }}>{`${tool.masks[0].name} ${tool.masks[0].feather.join()} ${tool.masks[0].path}`}</button> : "keine Maske"}
  </div>;
}

it("offers the masks of the single opened layer and gives the canvas the focus after closing", () => {
  useMaskEditingStore.getState().setLayer(maskEditingKey(1, 7));
  const { rerender } = render(<Host />);
  const mask = screen.getByRole("button", { name: "Maske 1 2,3 masks/mask/path" });
  act(() => { mask.click(); });
  expect(screen.getByText("keine Maske")).toBeDefined();
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Bühne" }));
  act(() => useMaskEditingStore.getState().setLayer(maskEditingKey(1, 7)));
  for (const props of [{ layers: [{ ...layer, locked: true }] }, { selectedLayers: [7, 8] }, { layers: [] }]) {
    rerender(<Host {...props} />);
    expect(screen.queryByRole("button")).toBeNull();
  }
});
