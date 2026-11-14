import type { RefObject } from "react";
import type { z } from "zod";
import type { previewSettingsSchema } from "../lib/preview-plan";
import type { PreviewDelta } from "./preview-stream";

export type PreviewSettings = z.infer<typeof previewSettingsSchema>;
export type PreviewPlan = PreviewSettings["plan"];

export type PreviewBufferFrame = ImageData | PreviewDelta;

export interface PreviewBuffer {
  frames: Map<number, PreviewBufferFrame>;
  width: number;
  height: number;
  readonly pending: boolean;
  readonly preparedFrames: number;
  readonly error?: unknown;
  preload?: (frame: number) => void;
  waitForFrame?: (frame: number, signal: AbortSignal) => Promise<void>;
  dispose: () => void;
}

export interface PreviewClock {
  subscribe: (listener: () => void) => () => void;
  getTime: () => number | null;
  update: (time: number | null) => void;
}

export interface PlaybackSurface {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  active: boolean;
  preparing: boolean;
  progress: number;
}

export interface PreviewBufferOptions {
  comp: number;
  settings: PreviewSettings;
  width: number;
  height: number;
  frameRate: number;
  signal: AbortSignal;
  onProgress: (progress: number) => void;
  onReady?: (buffer: PreviewBuffer) => void;
}

export interface PreviewPlayerOptions {
  settings: PreviewSettings;
  buffer: PreviewBuffer;
  canvas: HTMLCanvasElement;
  frameRate: number;
  clock: PreviewClock;
  onEnd: (frame: number) => void;
  onError: (error: unknown) => void;
}

export interface PlaybackTimeProps {
  time: number;
  clock: PreviewClock;
  frameRate: number;
}

export interface PlaybackRun {
  controller: AbortController;
  settings?: PreviewSettings;
  stopPlayer?: () => number;
  finishing: boolean;
}
