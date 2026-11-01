import type { RefObject } from "react";
import type { ViewerTool } from "./scene";

export interface ViewerShortcutsOptions {
  stageRef: RefObject<HTMLDivElement | null>;
  busy: boolean;
  tool: ViewerTool;
  setTool: (tool: ViewerTool) => void;
  cancel: () => void;
  onZoom: (factor: number | null) => void;
  onGrid: () => void;
}
