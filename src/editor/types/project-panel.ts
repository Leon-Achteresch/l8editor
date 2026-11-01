import type { ExecuteCommand } from "./properties";
import type { Snapshot } from "./editor";

export interface ProjectPanelProps {
  project: Snapshot["project"] | null;
  active: boolean;
  busy: boolean;
  execute: ExecuteCommand;
}
