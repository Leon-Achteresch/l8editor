import type { ExecuteCommand } from "./properties";
import type { ShortcutBinding } from "./shortcuts";

export interface ProjectMenuOptions {
  busy: boolean;
  active: boolean;
  path: string | null | undefined;
  execute: ExecuteCommand;
  onRequest: (binding: ShortcutBinding) => void;
  onShortcuts: () => void;
  onExport?: () => void;
}
