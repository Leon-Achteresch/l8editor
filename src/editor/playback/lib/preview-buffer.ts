import { previewFrames, previewSize } from "./preview-plan";
import { streamPreview } from "./preview-stream";
import type { PreviewBuffer, PreviewBufferFrame, PreviewBufferOptions } from "../types/preview";

export async function preparePreview(options: PreviewBufferOptions): Promise<PreviewBuffer> {
  const { settings, signal, frameRate, onProgress } = options;
  const indices = previewFrames(settings);
  const size = previewSize(options.width, options.height, indices.length, settings);
  const frames = new Map<number, PreviewBufferFrame>();
  let disposed = false;
  let ready = false;
  let complete = false;
  const dispose = () => { disposed = true; frames.clear(); };
  const buffer: PreviewBuffer = { ...size, frames, dispose, get pending() { return !disposed && !complete; } };
  const received = () => {
    onProgress(frames.size / indices.length);
    if (!ready && frames.has(settings.plan.first)) {
      ready = true;
      options.onReady?.(buffer);
    }
  };
  try {
    await streamPreview({ comp: options.comp, frames: indices, frameRate, firstFrame: settings.plan.first,
      maxSide: Math.max(size.width, size.height), signal,
      onFrame: async (pixels) => {
        signal.throwIfAborted();
        if (disposed) return;
        if ("sourceFrame" in pixels) {
          const image = frames.get(pixels.sourceFrame);
          if (!image) throw new Error("Referenzbild der Vorschau fehlt.");
          if ("patches" in pixels) {
            if (pixels.width !== size.width || pixels.height !== size.height) throw new Error("Ungültige Vorschauauflösung.");
            frames.set(pixels.frame, pixels);
          } else {
            frames.set(pixels.frame, image);
          }
          received();
          return;
        }
        const { frame, width, height, rgba } = pixels;
        if (width !== size.width || height !== size.height) throw new Error("Ungültige Vorschauauflösung.");
        frames.set(frame, new ImageData(rgba, width, height));
        received();
      } });
    complete = true;
    return buffer;
  } catch (error) {
    dispose();
    throw error;
  }
}
