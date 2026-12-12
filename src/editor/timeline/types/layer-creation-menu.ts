import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";
import type { TimelineLayer } from "./row";

export interface LayerCreationMenuProps {
  busy: boolean;
  execute: ExecuteCommand;
  comp?: NonNullable<Snapshot["comp"]> | null;
  layer?: TimelineLayer;
}
