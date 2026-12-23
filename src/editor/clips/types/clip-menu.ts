import type { ReactNode } from "react";
import type { EngineCommand } from "../../types/editor";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";

export interface ClipContextMenuProps {
  comp: Snapshot["comp"];
  selectedLayers: number[];
  commands: EngineCommand[];
  busy: boolean;
  execute: ExecuteCommand;
  onCommand: (command: string) => void;
  children: ReactNode;
}

export interface ClipMenuTarget {
  clip?: number;
  track?: string;
}

export interface ClipMenuEntry {
  command: string;
  params?: Record<string, unknown>;
  label?: string;
  danger?: boolean;
}
