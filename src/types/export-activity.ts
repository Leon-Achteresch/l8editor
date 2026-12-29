export interface ExportActivityState {
  running: boolean;
  since: number | null;
  start: (since: number) => void;
  finish: () => void;
  reset: () => void;
}
