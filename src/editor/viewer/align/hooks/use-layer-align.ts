import { useState } from "react";
import { MIN_ALIGN_TO_SELECTION, MIN_DISTRIBUTE } from "../lib/layer-align";
import type { AlignEdge, AlignTarget, LayerAlignOptions } from "../types/layer-align";

export function useLayerAlign({ selectedLayers, busy, execute }: LayerAlignOptions) {
  const [target, setTarget] = useState<AlignTarget>("selection");
  const count = selectedLayers.length;
  const disabled = busy || count === 0;
  return {
    target,
    setTarget,
    disabled,
    alignDisabled: disabled || (target === "selection" && count < MIN_ALIGN_TO_SELECTION),
    distributeDisabled: disabled || count < MIN_DISTRIBUTE,
    align: (edge: AlignEdge) => execute("layer.align", { edge, to: target, layers: selectedLayers }),
    distribute: (mode: AlignEdge) => execute("layer.distribute", { mode, layers: selectedLayers }),
  };
}
