import type { PreviewBufferFrame } from "../types/preview";
import type { PreviewDecodedFrame } from "../types/preview-stream";

export function cachePreviewFrame(frames: Map<number, PreviewBufferFrame>, pixels: PreviewDecodedFrame, width: number, height: number) {
  if ("sourceFrame" in pixels) {
    const source = frames.get(pixels.sourceFrame);
    if (!source) throw new Error("Referenzbild der Vorschau fehlt.");
    if (!("patches" in pixels)) { frames.set(pixels.frame, source); return; }
  }
  if (pixels.width !== width || pixels.height !== height) throw new Error("Ungültige Vorschauauflösung.");
  frames.set(pixels.frame, "rgba" in pixels ? new ImageData(pixels.rgba, width, height) : pixels);
}
