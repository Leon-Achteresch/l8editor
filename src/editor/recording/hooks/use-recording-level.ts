import { useEffect, useRef } from "react";
import { readLevels } from "../lib/level-reader";

const TOO_LOUD = 0.95;

export function useRecordingLevel(stream: MediaStream) {
  const meter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const levels = readLevels(stream);
    let frame = 0;
    const draw = () => {
      const { peak, level } = levels.read();
      if (meter.current) {
        meter.current.style.setProperty("--level", String(level));
        meter.current.dataset.loud = String(peak > TOO_LOUD);
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(frame); levels.close(); };
  }, [stream]);
  return meter;
}
