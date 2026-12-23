import type { LayerTimelineProps } from "./row";
import type { TimelineCutController } from "./cut-tool";
import type { EngineCommand } from "../../types/editor";

export type TimelineView = "layers" | "tracks" | "render";
export interface TimelineWorkspaceProps extends LayerTimelineProps {
  view: TimelineView;
  cutTool: TimelineCutController;
  onClearFilter?: () => void;
  onViewChange: (view: TimelineView) => void;
  commands?: EngineCommand[];
  onCommand?: (command: string) => void;
}
export interface RenderQueuePanelProps extends Pick<LayerTimelineProps, "comp" | "busy" | "execute" | "revision"> {
  active?: boolean;
}
