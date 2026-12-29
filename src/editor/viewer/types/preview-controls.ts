import type { ReactNode } from "react";
import type { PreviewPanelProps } from "./preview-panel";
import type { PreviewClock } from "../../playback/types/preview";

export interface PreviewControlsProps extends PreviewPanelProps {
  clock: PreviewClock;
  pinnedAway?: boolean;
  recording?: ReactNode;
}
