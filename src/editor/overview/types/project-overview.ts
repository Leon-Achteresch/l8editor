import type { Snapshot } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { ShortcutBinding } from "../../shortcuts/types/shortcuts";

export interface ProjectOverviewProps {
  open: boolean;
  notice?: string | null;
  onOpenChange: (open: boolean) => void;
  snapshot: Snapshot | null;
  busy: boolean;
  engineError: string | null;
  execute: ExecuteCommand;
  onCreate: () => void;
  onRequest: (binding: ShortcutBinding) => void;
}
