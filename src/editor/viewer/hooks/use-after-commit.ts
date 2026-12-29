import { useCallback, useLayoutEffect, useState } from "react";

export function useAfterCommit() {
  const [task, setTask] = useState<(() => void) | null>(null);
  useLayoutEffect(() => { task?.(); }, [task]);
  return useCallback((next: () => void) => { setTask(() => next); }, []);
}
