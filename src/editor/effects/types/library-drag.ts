import type { LibraryEntry, LibraryLayer } from "./effect-library";
import type { LibraryStage } from "./effects-panel";

export interface LibraryDropTarget {
  layer: LibraryLayer;
  box: { left: number; top: number; width: number; height: number };
}

export interface LibraryDrag {
  entry: LibraryEntry;
  x: number;
  y: number;
  target: LibraryDropTarget | null;
  layers: LibraryLayer[];
  accepted: boolean;
  hint: string;
}

export interface LibraryDragOptions {
  stage: LibraryStage | null;
  onStart: (entry: LibraryEntry) => void;
  onDrop: (entry: LibraryEntry, layers: LibraryLayer[]) => void;
}

export interface LibraryDragGhostProps {
  drag: LibraryDrag;
}
