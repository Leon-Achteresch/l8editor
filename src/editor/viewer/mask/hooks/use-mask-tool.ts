import { useMemo } from "react";
import { flushSync } from "react-dom";
import { maskEditingKey, useMaskEditingStore } from "@/stores/mask-editing-store";
import type { CompositionCanvasProps } from "../../types/canvas";
import { layerMasks } from "../lib/layer-masks";

export function useMaskTool({ comp, layers, selectedLayers, layerTree, playback }: CompositionCanvasProps) {
  const editing = useMaskEditingStore((state) => state.layer);
  const setEditing = useMaskEditingStore((state) => state.setLayer);
  const layer = selectedLayers.length === 1 ? layers.find((item) => item.id === selectedLayers[0]) : undefined;
  const wanted = layer !== undefined && !layer.locked && !playback?.active && editing === maskEditingKey(comp.id, layer.id);
  const masks = useMemo(() => wanted ? layerMasks(layerTree) : [], [wanted, layerTree]);
  if (!layer || !masks.length) return null;
  return { layer, masks, close: () => flushSync(() => setEditing(null)) };
}
