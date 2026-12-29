import type { Snapshot } from "../../types/editor";
import type { EditorFrame } from "../../types/frame";
import type { ViewerLayer } from "./scene";

export interface HostUpdate {
  success: boolean;
  layers?: ViewerLayer[];
  frame?: EditorFrame;
}

export interface CanvasHostProps {
  comp: NonNullable<Snapshot["comp"]>;
  layers: ViewerLayer[];
  selectedLayers: number[];
  frame: EditorFrame;
  execute: (command: string, params: Record<string, unknown>) => Promise<HostUpdate>;
}
