import type { ViewerTool } from "./scene";

export interface CanvasToolMenuProps {
  tool?: ViewerTool;
  onTool?: (tool: ViewerTool) => void;
  busy?: boolean;
  canTrack?: boolean;
}
