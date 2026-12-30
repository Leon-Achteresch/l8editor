import { useContext } from "react";
import { useStudioStore } from "../../lib/studio-store";
import type { StudioState } from "../../types/studio-state";
import { besideState, StudioPaneContext } from "../lib/studio-pane";

export function useStudioPane() {
  return useContext(StudioPaneContext);
}

export function useStudioChat<T>(select: (state: StudioState) => T): T {
  const pane = useStudioPane();
  return useStudioStore((state) => select(pane === "beside" ? besideState(state) : state));
}
