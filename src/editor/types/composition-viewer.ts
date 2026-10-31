import type { Snapshot } from "./editor";
import type { ExecuteCommand } from "./properties";
import type { ViewerLayer } from "../viewer/types/scene";

export interface CompositionViewerProps {
  comp: Snapshot["comp"];
  frame: string | null;
  busy: boolean;
  onCreate: () => void;
  onDemo: () => void;
  layers?: ViewerLayer[];
  selectedLayers?: number[];
  time?: number;
  execute?: ExecuteCommand;
}
