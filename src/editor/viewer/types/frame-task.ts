export interface FrameTask {
  request: (task: () => void) => void;
  cancel: () => void;
}
