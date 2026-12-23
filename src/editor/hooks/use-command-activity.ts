import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createLiveValue } from "../playback/lib/live-value";

export const BUSY_DELAY_MS = 150;

export function useCommandActivity() {
  const [running] = useState(() => createLiveValue(false));
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(0);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const begin = useCallback(() => {
    started.current += 1;
    running.set(true);
    timer.current ??= setTimeout(() => setBusy(true), BUSY_DELAY_MS);
  }, [running]);
  const finish = useCallback(() => setFinished(started.current), []);

  useLayoutEffect(() => {
    if (finished !== started.current) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    running.set(false);
    setBusy(false);
  }, [finished, running]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  return { busy, running, begin, finish };
}
