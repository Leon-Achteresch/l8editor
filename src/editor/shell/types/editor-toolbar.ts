import type { ExecuteCommand } from "../../inspector/types/properties";

export interface EditorToolbarProps {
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
  execute?: ExecuteCommand;
}
