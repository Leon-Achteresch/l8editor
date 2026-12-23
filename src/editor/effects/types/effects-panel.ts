import type { ExecuteCommand, PropertyContext } from "../../inspector/types/properties";
import type { TransitionLibraryProps } from "../../transitions/types/transition-library";
import type { ViewerLayer } from "../../viewer/types/scene";
import type { LibraryLayer } from "./effect-library";

export interface LibraryStage {
  projectGeneration: number;
  comp: number;
  width: number;
  height: number;
  busy: boolean;
  layers: LibraryLayer[];
  selected: number[];
  viewer: ViewerLayer[];
  highestUid?: () => number;
  execute: ExecuteCommand;
}

export interface EffectsPanelProps {
  active?: boolean;
  context: PropertyContext | null;
  stage?: LibraryStage | null;
  timeline?: Omit<TransitionLibraryProps, "active">;
  onShowProperties?: (addedAfter: number) => void;
  onPreview?: (time: number) => void;
}
