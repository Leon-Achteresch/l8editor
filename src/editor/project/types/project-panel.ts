import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";

export interface ProjectPanelProps {
  project: Snapshot["project"] | null;
  active: boolean;
  busy: boolean;
  execute: ExecuteCommand;
}
