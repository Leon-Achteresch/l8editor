import { useEffect, useState } from "react";
import { whenIdle } from "@/lib/when-idle";

export function useAfterStart(started: boolean, urgent = false) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (started && !settled) return whenIdle(() => setSettled(true));
  }, [started, settled]);
  if (urgent && !settled) setSettled(true);
  return settled || urgent;
}
