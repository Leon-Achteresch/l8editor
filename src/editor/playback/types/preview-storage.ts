import type { PreviewBufferFrame } from "./preview";
import type { PreviewDecodedFrame, PreviewStoredFrame } from "./preview-stream";

export interface PreviewStorageOptions {
  id: string;
  frames: number[];
  firstFrame: number;
  width: number;
  height: number;
}

export interface PreviewStorage {
  frames: Map<number, PreviewBufferFrame>;
  readonly error: unknown;
  receive: (frame: PreviewDecodedFrame) => void;
  mark: (frame: PreviewStoredFrame) => void;
  preload: (frame: number) => void;
  waitForFrame: (frame: number, signal: AbortSignal) => Promise<void>;
  dispose: () => void;
}
