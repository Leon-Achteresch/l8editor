import type { KeyframeDragTarget } from "./keyframe-drag";

export interface KeyframeMarkerProps {
  property: string;
  time: number;
  duration: number;
  incoming: string;
  outgoing: string;
  tooltip: string;
  selected: boolean;
  disabled: boolean;
  drag?: KeyframeDragTarget;
  onSelect: (toggle: boolean) => void;
  onJump: () => void;
}
