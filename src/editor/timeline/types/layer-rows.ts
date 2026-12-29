import type { Dispatch, KeyboardEventHandler, MouseEventHandler, Ref, RefObject, SetStateAction } from "react";
import type { LayerTimelineProps, TimelineLayer } from "./row";

export type FocusLayerRow = (index: number, onFocus: (button: HTMLButtonElement) => void) => void;

export interface PendingRowFocus {
  index: number;
  onFocus: (button: HTMLButtonElement) => void;
}

export interface LayerRowWindowOptions {
  layers: readonly TimelineLayer[];
  opened: ReadonlySet<number>;
  viewport: HTMLDivElement | null;
  body: RefObject<HTMLDivElement | null>;
  focusRow: Ref<FocusLayerRow | null>;
}

export interface LayerTimelineRowsProps extends Pick<LayerTimelineProps, "comp" | "time" | "selectedLayers" | "selectedKeys" | "busy" | "execute" | "cutMode" | "pendingCut" | "onCut" | "propertyTree" | "active"> {
  id: string;
  visible: TimelineLayer[];
  layers: TimelineLayer[];
  modes: boolean;
  duration: number;
  frameRate: number;
  revision: number;
  propertyFilter: string;
  expanded: Record<string, boolean>;
  setExpanded: Dispatch<SetStateAction<Record<string, boolean>>>;
  emptyMessage: string;
  viewport: HTMLDivElement | null;
  body: RefObject<HTMLDivElement | null>;
  focusRow: Ref<FocusLayerRow | null>;
  onKeyDown: KeyboardEventHandler<HTMLDivElement>;
  onLeave: () => void;
  onClick: MouseEventHandler<HTMLDivElement>;
}
