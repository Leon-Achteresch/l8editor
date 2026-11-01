import { previewFrames, previewSize } from "./preview-plan";
import { streamPreview } from "./preview-stream";
import { cachePreviewFrame } from "./preview-frame";
import { createPreviewStorage } from "./preview-storage";
import { PREVIEW_MEMORY_BYTES } from "./preview-limits";
import type { PreviewBuffer, PreviewBufferFrame, PreviewBufferOptions } from "../types/preview";

export async function preparePreview(options: PreviewBufferOptions): Promise<PreviewBuffer> {
  const { settings, signal, frameRate, onProgress } = options;
  const indices = previewFrames(settings);
  const size = previewSize(options.width, options.height, settings);
  const requestId = crypto.randomUUID();
  const storage = size.width * size.height * 4 * indices.length > PREVIEW_MEMORY_BYTES
    ? createPreviewStorage({ id: requestId, frames: indices, firstFrame: settings.plan.first, ...size }) : null;
  const frames = storage?.frames ?? new Map<number, PreviewBufferFrame>();
  let disposed = false;
  let ready = false;
  let complete = false;
  let preparedFrames = 0;
  const dispose = () => { disposed = true; frames.clear(); storage?.dispose(); };
  const buffer: PreviewBuffer = { ...size, frames, dispose,
    get pending() { return !disposed && !complete; }, get preparedFrames() { return preparedFrames; },
    get error() { return storage?.error; }, preload: storage?.preload, waitForFrame: storage?.waitForFrame };
  const received = () => {
    preparedFrames += 1;
    onProgress(preparedFrames / indices.length);
    if (!ready && frames.has(settings.plan.first)) {
      ready = true;
      options.onReady?.(buffer);
    }
  };
  try {
    await streamPreview({ requestId, comp: options.comp, frames: indices, frameRate, firstFrame: settings.plan.first,
      maxSide: Math.max(size.width, size.height), signal,
      onFrame: async (pixels) => {
        signal.throwIfAborted();
        if (disposed) return;
        if ("block" in pixels) {
          if (!storage) throw new Error("Unerwarteter Vorschau-Cacheblock.");
          storage.mark(pixels);
        } else if (storage) { storage.receive(pixels); }
        else { cachePreviewFrame(frames, pixels, size.width, size.height); }
        received();
      } });
    complete = true;
    return buffer;
  } catch (error) {
    dispose();
    throw error;
  }
}
