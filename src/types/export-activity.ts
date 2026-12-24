export interface ExportActivityState {
  running: boolean;
  start: () => void;
  finish: () => void;
}
