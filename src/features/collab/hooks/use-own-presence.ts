import { useEffect, useEffectEvent, useRef } from "react";
import { isRunning, useCollabStore } from "../lib/collab-store";
import { showPresence } from "../lib/collab-api";
import { locatePointer } from "../lib/locate-pointer";
import type { Pointer } from "../types/collab";
import type { CollabHostProps } from "../types/view";

const SEND_INTERVAL_MS = 40;

export function useOwnPresence({ snapshot, clock }: CollabHostProps) {
  const running = useCollabStore(isRunning);
  const pointer = useRef<Pointer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const send = useEffectEvent(() => {
    timer.current = undefined;
    void showPresence({
      comp: snapshot?.comp?.id ?? null, time: clock.getTime() ?? snapshot?.project.time ?? 0,
      layers: snapshot?.project.selectedLayers ?? [], pointer: pointer.current,
    }).catch((cause: unknown) => console.error("Gemeinsame Sitzung:", cause));
  });
  const schedule = useEffectEvent(() => { timer.current ??= setTimeout(send, SEND_INTERVAL_MS); });
  const locate = useEffectEvent((event: PointerEvent) => {
    pointer.current = event.type === "pointermove" ? locatePointer(event.target, event.clientX, event.clientY, snapshot?.comp ?? null) : null;
    schedule();
  });
  useEffect(() => {
    if (!running) return;
    const move = (event: PointerEvent) => locate(event);
    const stop = clock.subscribe(() => schedule());
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", move);
    return () => {
      stop();
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", move);
      clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [running, clock]);
  useEffect(() => { if (running) schedule(); }, [running, snapshot]);
}
