import type { ReferenceDropPoint } from "../types/reference-drop";
import { isReferenceFile } from "./reference-file";

const DROP_ZONE = "[data-reference-drop=on]";

export function droppedReference(paths: readonly string[], point: ReferenceDropPoint): string | null {
  const [path] = paths;
  const zone = document.querySelector(DROP_ZONE)?.getBoundingClientRect();
  if (!zone || paths.length !== 1 || path === undefined || !isReferenceFile(path)) return null;
  const scale = navigator.userAgent.includes("Windows") ? window.devicePixelRatio || 1 : 1;
  const [x, y] = [point.x / scale, point.y / scale];
  return x >= zone.left && x < zone.right && y >= zone.top && y < zone.bottom ? path : null;
}
