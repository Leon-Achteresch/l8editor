import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ReactNode } from "react";

export interface EditorToolbarProps {
  layoutProfiles?: ReactNode;
  history?: ReactNode;
  name: string;
  onProjects?: () => void;
  busy: boolean;
  connected?: boolean;
  active: boolean;
  dirty?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onExport: () => void;
  exportOpen?: boolean;
  execute?: ExecuteCommand;
}
