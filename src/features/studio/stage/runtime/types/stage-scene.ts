import type { StageJob, StageObject } from "../../types/stage-messages";

export interface StageScene {
  frames: number;
  hasSound: boolean;
  frame: (index: number, width: number, height: number) => Promise<() => Promise<ArrayBuffer>>;
  layout: (index: number) => Promise<StageObject[]>;
  sound: () => Promise<Float32Array<ArrayBuffer> | null>;
}

export type OpenScene = (job: StageJob, log: (line: string) => void) => Promise<StageScene>;
