import { create } from "zustand";
import type { CollabState } from "../types/collab";
import { IDLE_STATUS } from "./idle-status";

export const useCollabStore = create<CollabState>()(() => ({ status: IDLE_STATUS, dialogOpen: false, panelOpen: false, following: null, marks: {} }));

export function isRunning({ status }: CollabState) {
  return status.role !== null && status.phase !== "ended";
}

export function isGuest(state: CollabState) {
  return isRunning(state) && state.status.role === "guest";
}

export function openCollab() {
  useCollabStore.setState((state) => isRunning(state) ? { panelOpen: true } : { dialogOpen: true });
}

export function follow(id: number | null) {
  useCollabStore.setState({ following: id });
}
