import { useEffect, useLayoutEffect } from "react";
import type { RefObject } from "react";
import { useStudioStore } from "../../lib/studio-store";

function focusIsLost() {
  return document.activeElement === null || document.activeElement === document.body;
}

export function useComposerFocus(input: RefObject<HTMLTextAreaElement | null>) {
  const thread = useStudioStore((state) => state.activeThreadId);
  const setWatching = useStudioStore((state) => state.setWatching);
  useLayoutEffect(() => {
    if (focusIsLost() || (thread === null && document.activeElement instanceof HTMLButtonElement)) input.current?.focus({ preventScroll: true });
  }, [input, thread]);
  useEffect(() => {
    setWatching(true);
    return () => setWatching(false);
  }, [setWatching]);
}
