import { useSyncExternalStore } from "react";

export const STACKED_LAYOUT_QUERY = "(max-width: 950px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(STACKED_LAYOUT_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readStacked() {
  return window.matchMedia(STACKED_LAYOUT_QUERY).matches;
}

export function useStackedLayout() {
  return useSyncExternalStore(subscribe, readStacked, () => false);
}
