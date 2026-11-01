import { useLayoutEffect, useRef } from "react";
import type { EditorFrame } from "../../types/frame";

export function useCompositionFrame(frame: EditorFrame) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (typeof frame === "string") return;
    const context = canvas.current?.getContext("2d", { alpha: false });
    if (!context) throw new Error("Die Editorvorschau ist nicht verfügbar.");
    // Present before paint, without an image decoder or an extra blank frame.
    context.putImageData(new ImageData(frame.data, frame.width, frame.height), 0, 0);
  }, [frame]);
  return canvas;
}
