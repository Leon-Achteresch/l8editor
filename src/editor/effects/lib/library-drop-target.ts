import { hitLayer } from "../../viewer/lib/geometry";
import type { LibraryStage } from "../types/effects-panel";
import type { LibraryEntry } from "../types/effect-library";
import type { LibraryDrag, LibraryDropTarget } from "../types/library-drag";
import { addsLayer, layerMisfit } from "./layer-fit";

function timelineTarget(element: Element, stage: LibraryStage): LibraryDropTarget | null {
  const row = element.closest<HTMLElement>(".layer-timeline-row") ?? element.closest<HTMLElement>("[data-layer-target]");
  const layer = row && stage.layers.find((item) => item.id === Number(row.dataset.layerTarget));
  return row && layer ? { layer, box: row.getBoundingClientRect() } : null;
}

function canvasTarget(element: Element, x: number, y: number, stage: LibraryStage): LibraryDropTarget | null {
  const canvas = element.closest(".canvas-viewport")?.querySelector(".canvas-stage")?.getBoundingClientRect();
  if (!canvas?.width || !canvas.height) return null;
  const scale = canvas.width / stage.width;
  const hit = hitLayer(stage.viewer, [(x - canvas.left) / scale, (y - canvas.top) / scale], stage.selected);
  const layer = hit && stage.layers.find((item) => item.id === hit.id);
  if (!hit || !layer) return null;
  const xs = hit.quad.map((point) => point[0] * scale + canvas.left);
  const ys = hit.quad.map((point) => point[1] * scale + canvas.top);
  const left = Math.min(...xs), top = Math.min(...ys);
  return { layer, box: { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top } };
}

export function libraryDrop(entry: LibraryEntry, x: number, y: number, stage: LibraryStage): Omit<LibraryDrag, "entry" | "x" | "y"> {
  const element = document.elementFromPoint(x, y);
  if (addsLayer(entry)) return { target: null, layers: [], accepted: Boolean(element?.closest(".canvas-viewport") ?? element?.closest(".timeline-workspace")), hint: "Neue Ebene ganz hinten" };
  const target = element && (timelineTarget(element, stage) ?? canvasTarget(element, x, y, stage));
  if (!target) return { target: null, layers: [], accepted: false, hint: "Auf eine Ebene ziehen" };
  const spread = stage.selected.includes(target.layer.id) && entry.kind !== "effectValues";
  const layers = spread ? stage.selected.flatMap((id) => stage.layers.find((layer) => layer.id === id) ?? []) : [target.layer];
  const misfit = layerMisfit(entry, layers);
  return { target, layers, accepted: !misfit, hint: misfit ?? (layers.length > 1 ? `${layers.length} Ebenen` : target.layer.name) };
}
