import { useSyncExternalStore } from "react";
import { preparationText } from "./lib/preparation-text";
import type { PreparationProgressProps } from "./types/preview";

export function PreparationProgress({ progress }: PreparationProgressProps) {
  const current = useSyncExternalStore(progress.subscribe, progress.get);
  return <>
    <span>{preparationText(current)}</span>
    <progress aria-label="Vorrendern" max={1} value={current.share} />
  </>;
}
