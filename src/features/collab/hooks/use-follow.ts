import { useEffect, useEffectEvent } from "react";
import { follow, useCollabStore } from "../lib/collab-store";
import { peerPresences } from "../lib/peer-presence";
import type { CollabHostProps } from "../types/view";

const FOLLOW_INTERVAL_MS = 80;

export function useFollow({ snapshot, execute }: CollabHostProps) {
  const following = useCollabStore((state) => state.following);
  const people = useCollabStore((state) => state.status.participants);
  const catchUp = useEffectEvent(async (id: number) => {
    const seen = peerPresences.get().get(id);
    if (!seen?.comp || !snapshot) return;
    if (snapshot.comp?.id !== seen.comp && !await execute("comp.open", { comp: seen.comp })) return;
    if (snapshot.comp?.id !== seen.comp || Math.abs(snapshot.project.time - seen.time) > 1e-4) await execute("time.set", { time: seen.time });
  });
  useEffect(() => {
    if (following === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let working = false;
    const run = async () => {
      timer = undefined;
      if (working) { timer = setTimeout(run, FOLLOW_INTERVAL_MS); return; }
      working = true;
      try { await catchUp(following); } finally { working = false; }
    };
    const update = () => { timer ??= setTimeout(run, FOLLOW_INTERVAL_MS); };
    const release = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest("[data-collab-control]"))) follow(null);
    };
    const stop = peerPresences.subscribe(update);
    update();
    window.addEventListener("pointerdown", release, true);
    window.addEventListener("keydown", release, true);
    return () => {
      stop();
      clearTimeout(timer);
      window.removeEventListener("pointerdown", release, true);
      window.removeEventListener("keydown", release, true);
    };
  }, [following]);
  return people.find((person) => person.id === following) ?? null;
}
