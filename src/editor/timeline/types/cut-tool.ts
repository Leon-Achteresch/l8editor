export interface TimelineCutPosition {
  layer: number;
  time: number;
}

export interface TimelineCutTool {
  cutMode?: boolean;
  pendingCut?: TimelineCutPosition | null;
  onCut?: (layer: number, time: number) => void;
}
