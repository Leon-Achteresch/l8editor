import { IDENTITY } from "../lib/geometry";
import type { CanvasGesture, ViewerLayer } from "../types/scene";

export function viewerLayer(overrides: Partial<ViewerLayer> = {}): ViewerLayer {
  return { id: 1, quad: [[60, 40], [140, 40], [140, 80], [60, 80]],
    matrix: [[1, 0, 100], [0, 1, 60], [0, 0, 1]], parentMatrix: IDENTITY, parent: null,
    anchor: [0, 0, 0], position: [100, 60, 0], scale: [100, 100, 100], rotation: 0,
    separated: false, editable: true, locked: false, isText: false, text: null, space: null, ...overrides };
}

export function canvasGesture(overrides: Partial<CanvasGesture> = {}): CanvasGesture {
  return { pointer: 1, mode: "move", start: [100, 60], current: [120, 80], grab: [0, 0], dragged: true, layers: [viewerLayer()], selection: [1], click: [1], shift: false, alt: false, ...overrides };
}
