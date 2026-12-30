import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import { useStudioChat, useStudioPane } from "../lib/studio-pane";
import { focusIsLost } from "../lib/focus-is-lost";

export function useComposerFocus(input: RefObject<HTMLTextAreaElement | null>) {
  const pane = useStudioPane();
  const thread = useStudioChat((state) => state.activeThreadId);
  useLayoutEffect(() => {
    if (pane === "beside") return;
    if (focusIsLost() || (thread === null && document.activeElement instanceof HTMLButtonElement)) input.current?.focus({ preventScroll: true });
  }, [input, thread, pane]);
}
