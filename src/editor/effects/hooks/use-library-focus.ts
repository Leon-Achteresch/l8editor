import { useEffect, useEffectEvent } from "react";
import { LIBRARY_FOCUS_EVENT } from "../lib/library-focus-event";
import type { LibraryFocusOptions } from "../types/library-focus";

export function useLibraryFocus({ input, onFocus }: LibraryFocusOptions) {
  const changeKind = useEffectEvent(onFocus);
  useEffect(() => {
    let frame: number | undefined;
    const focus = (event: Event) => {
      const kind: unknown = event instanceof CustomEvent ? event.detail : undefined;
      if (kind !== "effect" && kind !== "preset" && kind !== "look") return;
      changeKind(kind);
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); });
    };
    window.addEventListener(LIBRARY_FOCUS_EVENT, focus);
    return () => { window.removeEventListener(LIBRARY_FOCUS_EVENT, focus); if (frame !== undefined) cancelAnimationFrame(frame); };
  }, [input]);
}
