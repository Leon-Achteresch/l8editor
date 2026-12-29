import type { RefObject } from "react";
import type { z } from "zod";
import type { previewSettingsSchema } from "../lib/preview-plan";
import type { FrameRange } from "./frame-cache";
import type { LiveValue } from "./live-value";
import type { PreviewTarget } from "./preview-session";

export type PreviewSettings = z.infer<typeof previewSettingsSchema>;
export type PreviewPlan = PreviewSettings["plan"];

export interface PreviewClock {
  subscribe: (listener: () => void) => () => void;
  getTime: () => number | null;
  update: (time: number | null) => void;
}

export type PlaybackPhase = "idle" | "preparing" | "playing" | "buffering" | "stopping";

export interface PreviewProgress {
  share: number;
  waitMs: number | null;
}

export interface PlaybackSurface {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  active: boolean;
  preparing: boolean;
  progress?: LiveValue<PreviewProgress>;
  notice: string | null;
}

export interface PreparationProgressProps {
  progress: LiveValue<PreviewProgress>;
}

export interface PreviewRunOptions {
  target: PreviewTarget;
  settings: PreviewSettings;
  canvas: HTMLCanvasElement;
  clock: PreviewClock;
  signal: AbortSignal;
  onPhase: (phase: "playing" | "buffering") => void;
  onProgress: (progress: PreviewProgress) => void;
  onCached: (ranges: readonly FrameRange[]) => void;
  onTruncated: (seconds: number) => void;
  onEnd: () => void;
  onError: (error: unknown) => void;
}

export interface PreviewRun {
  frame: () => number;
  started: () => boolean;
  stop: () => void;
}

export interface PlaybackTimeProps {
  time: number;
  clock: PreviewClock;
  frameRate: number;
}

export interface PlaybackRun {
  controller: AbortController;
  settings?: PreviewSettings;
  preview?: PreviewRun;
  finishing: boolean;
}
