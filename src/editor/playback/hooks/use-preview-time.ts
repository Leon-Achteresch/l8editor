import { useSyncExternalStore } from "react";
import type { PreviewClock } from "../types/preview";

const subscribe = () => () => {};
const getTime = () => null;

export function usePreviewTime(clock: PreviewClock | undefined, time: number) {
  return useSyncExternalStore(clock?.subscribe ?? subscribe, clock?.getTime ?? getTime) ?? time;
}
