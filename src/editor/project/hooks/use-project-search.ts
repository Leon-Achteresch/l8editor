import { useEffect } from "react";
import type { RefObject } from "react";
import { PROJECT_SEARCH_EVENT } from "../lib/project-search-event";

export function useProjectSearch(input: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    let frame: number | undefined;
    const focus = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); });
    };
    window.addEventListener(PROJECT_SEARCH_EVENT, focus);
    return () => { window.removeEventListener(PROJECT_SEARCH_EVENT, focus); if (frame !== undefined) cancelAnimationFrame(frame); };
  }, [input]);
}
