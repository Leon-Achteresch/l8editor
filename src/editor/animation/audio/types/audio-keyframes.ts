import type { Snapshot } from "../../../types/editor";
import type { ExecuteCommand } from "../../../inspector/types/properties";

export type AudioKeyframesTarget = "none" | "transform/position" | "transform/scale" | "transform/rotation" | "transform/opacity";

export interface AudioKeyframesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comp: Snapshot["comp"];
  selectedLayers: number[];
  execute: ExecuteCommand;
}
