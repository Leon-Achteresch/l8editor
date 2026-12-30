import type { KeyboardEvent } from "react";
import { useStudioStore } from "../../lib/studio-store";
import { sidebarRows } from "../lib/sidebar-rows";

const STEPS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };
const EVERYTHING = { query: "", closed: new Set<string>(), archiveOpen: false };

export function useThreadSteps(openThread: (id: string) => Promise<void>) {
  return (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey, shiftKey, target } = event;
    const step = STEPS[key];
    if (!step || !altKey || ctrlKey || metaKey || shiftKey) return;
    if (target instanceof HTMLTextAreaElement && target.value) return;
    const { projects, activeThreadId } = useStudioStore.getState();
    const threads = sidebarRows(projects, EVERYTHING).filter((row) => row.kind === "thread");
    const index = threads.findIndex(({ id }) => id === activeThreadId);
    const next = threads.at(index < 0 ? 0 : Math.min(Math.max(index + step, 0), threads.length - 1));
    event.preventDefault();
    if (next && next.id !== activeThreadId) void openThread(next.id);
  };
}
