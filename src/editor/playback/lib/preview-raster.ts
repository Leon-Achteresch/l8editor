import type { PreviewBuffer, PreviewBufferFrame } from "../types/preview";
import type { PreviewDelta } from "../types/preview-stream";

/** Reconstruct exact pixels on demand; sequential playback reuses one working image. */
export function createPreviewRaster(buffer: PreviewBuffer) {
  let current: PreviewBufferFrame | undefined;
  let working: ImageData | undefined;
  return (frame: number): ImageData => {
    const target = buffer.frames.get(frame);
    if (!target) throw new Error(`Vorschaubild ${frame} fehlt.`);
    if ("data" in target) { current = target; return target; }
    if (target === current && working) return working;
    working ??= new ImageData(new Uint8ClampedArray(buffer.width * buffer.height * 4), buffer.width, buffer.height);
    const chain: PreviewDelta[] = [];
    let source: PreviewBufferFrame | undefined = target;
    while (source && !("data" in source) && source !== current) {
      if (chain.length >= buffer.frames.size) throw new Error("Ungültige Vorschauverknüpfung.");
      chain.push(source);
      source = buffer.frames.get(source.sourceFrame);
    }
    if (!source) throw new Error("Referenzbild der Vorschau fehlt.");
    if ("data" in source) working.data.set(source.data);
    for (const delta of chain.reverse()) {
      for (const patch of delta.patches) working.data.set(patch.rgba, patch.offset);
    }
    current = target;
    return working;
  };
}
