import { useEffect, useRef } from "react";
import type { PointerEvent } from "react";
import { scrubTime } from "../lib/scrub-time";
import type { TimelineScrubberProps, TimelineScrubPointer } from "../types/scrubber";

const NAVIGATION_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

export function useTimelineScrubber({ execute, onDraft, scrub, duration, frameRate, disabled }: TimelineScrubberProps) {
  const pointer = useRef<TimelineScrubPointer | null>(null);
  const draft = useRef<number | null>(null);
  const version = useRef(0);
  const latestScrub = useRef(scrub);
  latestScrub.current = scrub;
  useEffect(() => () => { version.current++; latestScrub.current?.cancel(); }, []);

  const change = (time: number) => {
    version.current++;
    draft.current = time;
    onDraft(time);
    scrub?.seek(time);
  };
  const commit = () => {
    const time = draft.current;
    if (time === null) return;
    draft.current = null;
    const current = ++version.current;
    // With the standalone fallback, preserve the existing synchronous draft reset.
    const update = scrub ? scrub.commit(time) : execute("time.set", { time });
    if (!scrub) onDraft(null);
    void update.finally(() => { if (current === version.current) onDraft(null); });
  };
  const cancel = () => {
    pointer.current = null;
    version.current++;
    draft.current = null;
    onDraft(null);
    scrub?.cancel();
  };
  const movePointer = (event: PointerEvent<HTMLInputElement>) => {
    const drag = pointer.current;
    if (!drag || drag.id !== event.pointerId) return;
    change(scrubTime(event.clientX, drag.left, drag.width, duration, frameRate));
  };
  return { change, commit, cancel, blur: () => { pointer.current = null; commit(); },
    pointerDown: (event: PointerEvent<HTMLInputElement>) => {
      if (disabled || event.button !== 0) return;
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      pointer.current = { id: event.pointerId, left: rect.left, width: rect.width };
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      movePointer(event);
    },
    pointerMove: movePointer,
    pointerUp: (event: PointerEvent<HTMLInputElement>) => {
      if (pointer.current && pointer.current.id !== event.pointerId) return;
      movePointer(event);
      pointer.current = null;
      commit();
    },
    keyUp: (key: string) => { if (NAVIGATION_KEYS.has(key)) commit(); } };
}
