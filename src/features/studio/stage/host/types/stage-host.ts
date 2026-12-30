import type { StageJob, StageObject, StageReply, StageRequest } from "../../types/stage-messages";

export type StageAnswer = Exclude<StageReply, { type: "failed" | "log" }>;
export type StageFrameReply = Extract<StageReply, { type: "frame" }>;
export type StageReady = Extract<StageReply, { type: "ready" }>;

export interface StagePort {
  onmessage: ((event: MessageEvent<unknown>) => void) | null;
  postMessage: (message: StageRequest) => void;
  close: () => void;
}

export interface StageOutcome {
  error?: { message: string; line?: number };
  log: string[];
}

export interface StageBackend {
  job: (id: string) => Promise<StageJob>;
  frame: (id: string, frame: StageFrameReply) => Promise<boolean>;
  layout: (id: string, index: number, objects: StageObject[]) => Promise<void>;
  sound: (id: string, samples: Float32Array) => Promise<void>;
  done: (id: string, outcome: StageOutcome) => Promise<void>;
}

export interface OpenStage {
  port: StagePort;
  loaded: Promise<void>;
  close: () => void;
}

export type StageOpener = (job: StageJob) => Promise<OpenStage>;

export interface StageTalk {
  start: (job: StageJob) => Promise<StageReady>;
  requestFrame: (index: number, size: StageSize | null) => void;
  requestLayout: (index: number) => void;
  frame: (index: number) => Promise<StageFrameReply>;
  layout: (index: number) => Promise<StageObject[]>;
  sound: () => Promise<Float32Array | null>;
  guard: <T>(work: Promise<T>) => Promise<T>;
  within: <T>(work: Promise<T>) => Promise<T>;
  close: () => void;
}

export interface StageSize {
  width: number;
  height: number;
}

export interface StageHost {
  run: (id: string) => Promise<void>;
  cancel: (id: string) => void;
}
