import { useEffect, useRef } from "react";
import { readLevels } from "@/editor/recording/lib/level-reader";

const STEP_MS = 70;

export function useVoiceWave(stream: MediaStream) {
  const wave = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const levels = readLevels(stream);
    const history: number[] = [];
    const timer = setInterval(() => {
      const bars = wave.current?.children;
      if (!bars) return;
      history.push(levels.read().level);
      if (history.length > bars.length) history.shift();
      const empty = bars.length - history.length;
      history.forEach((level, index) => { (bars[empty + index] as HTMLElement).style.setProperty("--level", level.toFixed(3)); });
    }, STEP_MS);
    return () => { clearInterval(timer); levels.close(); };
  }, [stream]);
  return wave;
}
