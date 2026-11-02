import type { ExecuteCommand } from "./properties";

export interface EditorToolbarProps {
  name: string;
  onProjects?: () => void;
  busy: boolean;
  active: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onCreate: () => void;
  onDemo: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onShortcuts?: () => void;
  onExport: () => void;
  execute?: ExecuteCommand;
}
