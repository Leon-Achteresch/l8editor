import type { EngineCommand } from "./editor";

export interface EditorMenubarProps {
  commands: EngineCommand[];
  busy: boolean;
  onCommand: (command: EngineCommand) => void;
  onShortcuts?: () => void;
}
