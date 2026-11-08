import type { Snapshot } from "./editor";
import type { ExecuteCommand } from "./properties";
import type { ViewerLayer } from "../viewer/types/scene";
import type { PlaybackSurface } from "../playback/types/preview";
import type { EditorFrame } from "./frame";
import type { TimelineCutController } from "../timeline/types/cut-tool";

export interface CompositionViewerProps {
  comp: Snapshot["comp"];
  frame: EditorFrame | null;
  busy: boolean;
  onCreate: () => void;
  onDemo: () => void;
  layers?: ViewerLayer[];
  selectedLayers?: number[];
  time?: number;
  execute?: ExecuteCommand;
  playback?: PlaybackSurface;
  cutTool?: TimelineCutController;
}
