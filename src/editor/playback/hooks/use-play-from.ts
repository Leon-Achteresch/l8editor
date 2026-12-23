import { useCallback, useEffect, useEffectEvent, useState } from "react";
import type { PlayFromOptions } from "../types/play-from";

export function usePlayFrom({ busy, playing, execute, onToggle }: PlayFromOptions) {
  const [requested, setRequested] = useState(false);
  const play = useEffectEvent(() => { setRequested(false); onToggle(); });
  useEffect(() => { if (requested && !busy) play(); }, [requested, busy]);
  return useCallback(async (time: number) => {
    if (playing) onToggle("stop");
    if (await execute("time.set", { time })) setRequested(true);
  }, [playing, execute, onToggle]);
}
