import type { ExecuteCommand } from "./properties";

export interface EditorToolbarProps {
  name: string;
  onProjects?: () => void;
  busy: boolean;
  active: boolean;
  dirty?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onCreate: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onShortcuts?: () => void;
  onExport: () => void;
  execute?: ExecuteCommand;
}
