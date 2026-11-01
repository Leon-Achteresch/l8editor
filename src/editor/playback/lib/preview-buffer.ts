import { previewFrames, previewSize } from "./preview-plan";
import { streamPreview } from "./preview-stream";
import type { PreviewBuffer, PreviewBufferOptions } from "../types/preview";

export async function preparePreview(options: PreviewBufferOptions): Promise<PreviewBuffer> {
  const { settings, signal, frameRate, onProgress } = options;
  const indices = previewFrames(settings);
  const size = previewSize(options.width, options.height, indices.length, settings);
  const frames = new Map<number, ImageData>();
  let disposed = false;
  const dispose = () => { disposed = true; frames.clear(); };
  try {
    await streamPreview({ comp: options.comp, frames: indices, frameRate,
      maxSide: Math.max(size.width, size.height), signal,
      onFrame: async (pixels) => {
        signal.throwIfAborted();
        if (disposed) return;
        if ("sourceFrame" in pixels) {
          const image = frames.get(pixels.sourceFrame);
          if (!image) throw new Error("Referenzbild der Vorschau fehlt.");
          frames.set(pixels.frame, image);
          onProgress(frames.size / indices.length);
          return;
        }
        const { frame, width, height, rgba } = pixels;
        if (width !== size.width || height !== size.height) throw new Error("Ungültige Vorschauauflösung.");
        frames.set(frame, new ImageData(rgba, width, height));
        onProgress(frames.size / indices.length);
      } });
    return { ...size, frames, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
