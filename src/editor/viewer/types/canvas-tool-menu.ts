import type { ViewerTool } from "./scene";

export interface CanvasToolMenuProps {
  tool?: ViewerTool;
  onToolFocus?: () => void;
  onTool?: (tool: ViewerTool) => void;
  busy?: boolean;
  canTrack?: boolean;
  cutMode?: boolean;
  canCut?: boolean;
  onCut?: () => void;
}
