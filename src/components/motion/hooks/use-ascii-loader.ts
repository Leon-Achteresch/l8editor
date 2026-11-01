import type { AsciiProps } from "@/components/motion/types/ascii";
import { useEffect, useState } from "react";

export function useAsciiLoader({
  frames,
  speed,
  reduce,
}: Pick<AsciiProps, "frames" | "speed" | "reduce">) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    // Reduced motion slows the cycle rather than stopping it — it's a glyph
    // swap, not on-screen movement.
    const step = ((reduce ? speed * 2.5 : speed) / frames.length) * 1000;
    const id = setInterval(() => setFrame((f) => (f + 1) % frames.length), step);
    return () => clearInterval(id);
  }, [frames.length, speed, reduce]);
  return { frame };
}
