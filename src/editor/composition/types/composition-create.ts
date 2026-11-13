import type { ExecuteCommand } from "../../inspector/types/properties";

export interface CompositionCreateDialogProps {
  busy: boolean;
  execute: ExecuteCommand;
  onClose: () => void;
}
