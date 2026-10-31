import type { ShortcutBinding } from "./shortcuts";
import type { ExecuteCommand } from "./properties";
export interface ShortcutDialogProps {
  binding: ShortcutBinding;
  busy: boolean;
  execute: ExecuteCommand;
  onClose: () => void;
}
