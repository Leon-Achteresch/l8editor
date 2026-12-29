import type { StoreApi } from "zustand";
import type { StudioData } from "../types/studio-state";
import { storeDrafts } from "./studio-drafts";

const PAUSE_MS = 300;

export function keepDraftsStored(store: Pick<StoreApi<StudioData>, "getState" | "subscribe">) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  function flush() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    storeDrafts(store.getState().drafts);
  }

  store.subscribe((state, previous) => {
    if (state.drafts !== previous.drafts) timer ??= setTimeout(flush, PAUSE_MS);
  });
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", flush);
}
