import type { ShortcutBinding } from "./shortcuts";
import type { ExecuteCommand } from "../../inspector/types/properties";
export interface ShortcutDialogProps {
  binding: ShortcutBinding;
  busy: boolean;
  execute: ExecuteCommand;
  onClose: () => void;
}
