import { useEffect, useEffectEvent, useRef } from "react";

export function useOpenTarget(path: string | null, ready: boolean, open: (path: string) => void) {
  const tried = useRef<string | null>(null);
  const openTarget = useEffectEvent(open);
  useEffect(() => {
    if (path === null) tried.current = null;
    if (path === null || !ready || tried.current === path) return;
    tried.current = path;
    openTarget(path);
  }, [path, ready]);
}
