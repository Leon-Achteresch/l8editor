import type { LayerTimelineProps } from "./row";

export type TimelineView = "layers" | "tracks" | "render";
export interface TimelineWorkspaceProps extends LayerTimelineProps {
  view: TimelineView;
  onViewChange: (view: TimelineView) => void;
}
export type RenderQueuePanelProps = Pick<LayerTimelineProps, "comp" | "busy" | "execute" | "revision">;
