import type { ExecuteCommand } from "../../types/properties";

export interface CompositionCreateDialogProps {
  busy: boolean;
  execute: ExecuteCommand;
  onClose: () => void;
}
