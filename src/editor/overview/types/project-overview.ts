import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../types/properties";
import type { ShortcutBinding } from "../../types/shortcuts";

export interface ProjectOverviewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshot: Snapshot | null;
  busy: boolean;
  engineError: string | null;
  execute: ExecuteCommand;
  onCreate: () => void;
  onRequest: (binding: ShortcutBinding) => void;
}
