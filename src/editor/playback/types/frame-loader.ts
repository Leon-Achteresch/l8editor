export interface FrameLoaderOptions {
  frameBytes: number;
  slots: number;
  memory: ArrayBuffer | null;
  read: (frame: number, offset: number | null) => Promise<ArrayBuffer | null>;
  onLoad: () => void;
  onError: (error: unknown) => void;
}

export interface FrameLoader {
  want: (frames: readonly number[]) => void;
  get: (frame: number) => Uint8Array<ArrayBuffer> | undefined;
  dispose: () => void;
}
