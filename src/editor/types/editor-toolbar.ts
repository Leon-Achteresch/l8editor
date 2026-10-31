import type { EditorMenubarProps } from "./editor-menubar";

export interface EditorToolbarProps {
  name: string;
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
  menu?: EditorMenubarProps;
}
