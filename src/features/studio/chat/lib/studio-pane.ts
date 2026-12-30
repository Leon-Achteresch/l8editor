import { createContext, useContext } from "react";
import { EMPTY_DRAFT } from "../../lib/studio-drafts";
import { newDraftKey } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import type { StudioState } from "../../types/studio-state";
import type { StudioPane } from "../types/studio-pane";

export const StudioPaneContext = createContext<StudioPane>("active");

const seen = new WeakMap<StudioState, StudioState>();

function besideState(state: StudioState): StudioState {
  const { beside, drafts } = state;
  if (!beside) return state;
  const known = seen.get(state);
  if (known) return known;
  const scoped = { ...state, activeThreadId: beside.thread, newThreadProject: beside.thread === null ? beside.project : null, loadError: null, draft: drafts[beside.thread ?? newDraftKey(beside.project)] ?? EMPTY_DRAFT };
  seen.set(state, scoped);
  return scoped;
}

export function useStudioPane() {
  return useContext(StudioPaneContext);
}

export function useStudioChat<T>(select: (state: StudioState) => T): T {
  const pane = useStudioPane();
  return useStudioStore((state) => select(pane === "beside" ? besideState(state) : state));
}
