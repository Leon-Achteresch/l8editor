import type { LucideIcon } from "lucide-react";
import type { ViewerTool } from "./scene";

export interface CanvasToolDefinition {
  value: ViewerTool;
  title: string;
  icon: LucideIcon;
  shortcut?: string;
}
