import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ViewerLayer } from "./scene";
import type { PlaybackSurface } from "../../playback/types/preview";
import type { EditorFrame } from "../../types/frame";
import type { TimelineCutController } from "../../timeline/types/cut-tool";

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
  generation?: number;
  revision?: number;
}
