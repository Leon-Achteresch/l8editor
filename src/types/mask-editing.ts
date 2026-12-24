export interface MaskSelection {
  mask: number | null;
  points: number[];
}

export interface MaskEditingState {
  layer: string | null;
  opening: boolean;
  selection: MaskSelection;
  setLayer: (layer: string | null) => void;
  opened: () => void;
  select: (selection: MaskSelection) => void;
}
