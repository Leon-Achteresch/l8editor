import { useScrambleLoader } from "../hooks/use-scramble-loader";

import type { PartProps } from "../types/loader";

export function Scramble({ size, speed, reduce }: PartProps) {
  const { text } = useScrambleLoader({ speed, reduce });

  return (
    <span
      className="font-mono font-medium tracking-[0.2em] tabular-nums"
      style={{ fontSize: size * 0.42 }}
    >
      {text}
    </span>
  );
}
