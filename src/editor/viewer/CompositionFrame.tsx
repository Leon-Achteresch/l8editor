import { useState } from "react";
import type { CompositionFrameProps } from "./types/frame";
import { useCompositionFrame } from "./hooks/use-composition-frame";

export function CompositionFrame({ frame }: CompositionFrameProps) {
  const canvas = useCompositionFrame(frame);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  if (typeof frame === "string" && failedSource === frame) {
    return <p className="canvas-frame-status canvas-frame-error" role="alert">Vorschau konnte nicht geladen werden.</p>;
  }
  return typeof frame === "string"
    ? <img className="composition-frame" src={frame} alt="Kompositionsvorschau" draggable={false} onError={() => setFailedSource(frame)} />
    : <canvas className="composition-frame" ref={canvas} width={frame.width} height={frame.height} role="img" aria-label="Kompositionsvorschau" />;
}
