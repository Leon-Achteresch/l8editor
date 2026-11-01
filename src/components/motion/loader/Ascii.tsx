import { useAsciiLoader } from "../hooks/use-ascii-loader";
import type { AsciiProps } from "@/components/motion/types/ascii";

export function Ascii({ frames, size, speed, reduce }: AsciiProps) {
  const { frame } = useAsciiLoader({ frames, speed, reduce });

  return (
    <span className="font-mono leading-none tabular-nums" style={{ fontSize: size, lineHeight: 1 }}>
      {frames[frame % frames.length]}
    </span>
  );
}
