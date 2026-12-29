export interface SimulatedWorkers {
  workers: number;
  frameMs: number;
  warmUpMs: number;
  fps: number;
  seed?: number;
  slowdown?: number;
}
