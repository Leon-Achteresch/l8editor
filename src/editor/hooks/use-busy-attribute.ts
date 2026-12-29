import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import type { LiveValue } from "../playback/types/live-value";

export function useBusyAttribute(target: RefObject<HTMLElement | null>, running: LiveValue<boolean>, busy: boolean) {
  useLayoutEffect(() => {
    const update = () => target.current?.setAttribute("aria-busy", String(busy || running.get()));
    update();
    return running.subscribe(update);
  }, [target, running, busy]);
}
