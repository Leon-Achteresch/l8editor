import type { PreviewPanelProps } from "./preview-panel";
import type { PreviewClock } from "../../playback/types/preview";

export interface PreviewControlsProps extends PreviewPanelProps {
  clock: PreviewClock;
  pinnedAway?: boolean;
}
