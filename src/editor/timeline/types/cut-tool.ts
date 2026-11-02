export interface TimelineCutTool {
  cutMode?: boolean;
  onCut?: (layer: number, time: number) => void;
}
