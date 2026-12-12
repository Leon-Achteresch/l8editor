import type { ExecuteCommand } from "../../inspector/types/properties";
import type { TimelineLayer } from "./row";
import type { Snapshot } from "../../types/editor";

export interface SceneDetectionLauncherProps {
  comp: NonNullable<Snapshot["comp"]>;
  layer: TimelineLayer;
  busy: boolean;
  execute: ExecuteCommand;
}

export type SceneDetectionMode = "markers" | "split";

export interface SceneDetectionStateProps extends SceneDetectionLauncherProps {
  onClose: () => void;
}
