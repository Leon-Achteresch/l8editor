import type { Snapshot } from "./editor";

export interface CompositionViewerProps {
  comp: Snapshot["comp"];
  frame: string | null;
  busy: boolean;
  onCreate: () => void;
  onDemo: () => void;
}
