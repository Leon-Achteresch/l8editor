import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";
import type { TimelineLayer } from "./row";

export interface VectorizeDialogProps {
  comp: NonNullable<Snapshot["comp"]>;
  layer: TimelineLayer;
  busy: boolean;
  execute: ExecuteCommand;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface VectorizeStateProps extends Omit<VectorizeDialogProps, "open" | "onOpenChange"> {
  open: boolean;
  onClose: () => void;
}
