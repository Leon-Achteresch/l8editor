import type { ReactNode } from "react";
import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand, PropertyGroup } from "../../inspector/types/properties";
import type { ViewerLayer } from "./scene";
import type { PlaybackSurface } from "../../playback/types/preview";
import type { EditorFrame } from "../../types/frame";
import type { TimelineCutController } from "../../timeline/types/cut-tool";

export interface CompositionViewerProps {
  comp: Snapshot["comp"];
  pin?: Snapshot["viewerPin"];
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
  layerTree?: PropertyGroup;
  generation?: number;
  revision?: number;
  title?: ReactNode;
}

export type ViewerHeadingProps = Pick<CompositionViewerProps, "comp" | "pin" | "busy" | "execute" | "title"> & { generation: number; revision: number };
