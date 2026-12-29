import { useEffect, useState } from "react";

const ROWS_PER_FRAME = 3;
const NONE: ReadonlySet<number> = new Set();

export function useGradualRows(mounted: readonly number[], { enabled, paused }: { enabled: boolean; paused: boolean }) {
  const [complete, setComplete] = useState(NONE);
  useEffect(() => {
    if (!enabled || paused) return;
    const next = mounted.filter((id) => !complete.has(id)).slice(0, ROWS_PER_FRAME);
    if (next.length === 0) return;
    const frame = requestAnimationFrame(() => setComplete(new Set([...mounted.filter((id) => complete.has(id)), ...next])));
    return () => cancelAnimationFrame(frame);
  }, [mounted, complete, enabled, paused]);
  return enabled ? complete : null;
}
