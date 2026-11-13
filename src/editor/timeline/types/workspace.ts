import type { LayerTimelineProps } from "./row";
import type { TimelineCutController } from "./cut-tool";

export type TimelineView = "layers" | "tracks" | "render";
export interface TimelineWorkspaceProps extends LayerTimelineProps {
  view: TimelineView;
  cutTool: TimelineCutController;
  onClearFilter?: () => void;
  onViewChange: (view: TimelineView) => void;
}
export interface RenderQueuePanelProps extends Pick<LayerTimelineProps, "comp" | "busy" | "execute" | "revision"> {
  active?: boolean;
}
