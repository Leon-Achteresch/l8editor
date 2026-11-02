import type { Snapshot } from "./editor";
import type { ExecuteCommand } from "./properties";

export interface TimelineScrub {
  seek: (time: number) => void;
  commit: (time: number) => Promise<boolean>;
  cancel: () => void;
}

export interface ScrubPreviewOptions {
  comp: Snapshot["comp"];
  revision: number;
  execute: ExecuteCommand;
}
