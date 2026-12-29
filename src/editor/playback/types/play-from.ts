import type { ExecuteCommand } from "../../inspector/types/properties";

export interface PlayFromOptions {
  busy: boolean;
  playing: boolean;
  execute: ExecuteCommand;
  onToggle: (shortcut?: string) => void;
}
