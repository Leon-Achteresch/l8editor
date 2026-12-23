import type { EngineCommand } from "./editor";
import type { ExecuteCommand } from "../inspector/types/properties";
import type { ShortcutBinding } from "../shortcuts/types/shortcuts";

export interface ProjectMenuOptions {
  commands?: EngineCommand[];
  bindings?: ShortcutBinding[];
  onCommand?: (command: EngineCommand) => void;
  busy: boolean;
  active: boolean;
  path: string | null | undefined;
  execute: ExecuteCommand;
  onRequest: (binding: ShortcutBinding) => void;
  onShortcuts: () => void;
  onExport?: () => void;
  onOverview?: () => void;
  onHandover?: () => void;
  onRecord?: () => void;
}
