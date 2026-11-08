export interface TimelineCutPosition {
  layer: number;
  time: number;
}

export interface TimelineCutTool {
  cutMode?: boolean;
  pendingCut?: TimelineCutPosition | null;
  onCut?: (layer: number, time: number) => void;
}

export interface TimelineCutController {
  available: boolean;
  cutMode: boolean;
  pendingCut: TimelineCutPosition | null;
  error: string | null;
  activate: () => void;
  select: () => void;
  onCut: (layer: number, time: number) => void;
}
