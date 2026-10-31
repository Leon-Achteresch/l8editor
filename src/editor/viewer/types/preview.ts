export interface CanvasPreviewRequest extends Record<string, unknown> {
  comp: number;
  time: number;
  batch: { label: string; steps: { command: string; params: Record<string, unknown> }[] };
}
