import { useEffect, useState } from "react";

const TICK_MS = 250;

export function useElapsed(startedAt: number, running: boolean) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  const seconds = running ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
