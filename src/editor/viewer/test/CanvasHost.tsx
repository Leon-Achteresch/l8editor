import { useState } from "react";
import { CompositionCanvas } from "../CompositionCanvas";
import type { CanvasHostProps } from "../types/canvas-host";

export function CanvasHost({ comp, layers, selectedLayers, frame, execute }: CanvasHostProps) {
  const [state, setState] = useState({ layers, frame, busy: false });
  return <CompositionCanvas comp={comp} layers={state.layers} selectedLayers={selectedLayers} frame={state.frame} busy={state.busy} time={2.5}
    execute={async (command, params = {}) => {
      setState((current) => ({ ...current, busy: true }));
      const update = await execute(command, params);
      setState((current) => ({ layers: update.layers ?? current.layers, frame: update.frame ?? current.frame, busy: false }));
      return update.success;
    }} />;
}
