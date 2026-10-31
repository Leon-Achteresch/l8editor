import type { CommandPanelProps, Snapshot } from "./editor";

export interface ProjectPanelProps {
  project: Snapshot["project"] | null;
  active: boolean;
  busy: boolean;
  execute: CommandPanelProps["execute"];
}
