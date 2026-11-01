import type { CompositionFrameProps } from "./types/frame";
import { useCompositionFrame } from "./hooks/use-composition-frame";

export function CompositionFrame({ frame }: CompositionFrameProps) {
  const canvas = useCompositionFrame(frame);
  return typeof frame === "string"
    ? <img className="composition-frame" src={frame} alt="Kompositionsvorschau" draggable={false} />
    : <canvas className="composition-frame" ref={canvas} width={frame.width} height={frame.height} role="img" aria-label="Kompositionsvorschau" />;
}
