import { engineCall, frameSchema } from "../../lib/engine";
import { previewFrames, previewSize } from "./preview-plan";
import type { PreviewBuffer, PreviewBufferOptions } from "../types/preview";

export async function preparePreview(options: PreviewBufferOptions): Promise<PreviewBuffer> {
  const { settings, signal, frameRate, onProgress } = options;
  const indices = previewFrames(settings);
  const size = previewSize(options.width, options.height, indices.length, settings);
  const frames = new Map<number, ImageBitmap>();
  const dispose = () => { for (const bitmap of frames.values()) bitmap.close(); frames.clear(); };
  try {
    for (const frame of indices) {
      signal.throwIfAborted();
      const image = frameSchema.parse(await engineCall("l8.frame", { time: frame / frameRate, maxSide: Math.max(size.width, size.height) }));
      signal.throwIfAborted();
      const encoded = image.src.slice(image.src.indexOf(",") + 1);
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }), { resizeWidth: size.width, resizeHeight: size.height });
      if (signal.aborted) { bitmap.close(); signal.throwIfAborted(); }
      frames.set(frame, bitmap);
      onProgress(frames.size / indices.length);
    }
    return { ...size, frames, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
