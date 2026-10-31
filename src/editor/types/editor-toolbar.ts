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
  onExport: () => void;
}
