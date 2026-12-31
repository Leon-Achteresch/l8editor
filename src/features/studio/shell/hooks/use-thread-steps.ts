import type { KeyboardEvent } from "react";
import { useStudioStore } from "../../lib/studio-store";
import { sidebarRows } from "../lib/sidebar-rows";
import { useThreadListStore } from "../lib/thread-list-store";

const STEPS: Readonly<Record<string, number>> = { ArrowUp: -1, ArrowDown: 1 };
const DIGIT = /^Digit([1-9])$/;
const EVERYTHING = { query: "", closed: new Set<string>(), archiveOpen: false, found: [], unfolded: () => false };

export function useThreadSteps(openThread: (id: string) => Promise<void>) {
  return (event: KeyboardEvent) => {
    const { key, code, altKey, ctrlKey, metaKey, shiftKey, target } = event;
    const step = STEPS[key];
    const place = Number(DIGIT.exec(code)?.[1] ?? 0);
    if ((!step && !place) || !altKey || ctrlKey || metaKey || shiftKey) return;
    if (target instanceof HTMLTextAreaElement && target.value) return;
    const { projects, activeThreadId } = useStudioStore.getState();
    const { sort, projectOrder } = useThreadListStore.getState();
    const threads = sidebarRows(projects, { ...EVERYTHING, sort, projectOrder }).filter((row) => row.kind === "thread");
    const index = threads.findIndex(({ id }) => id === activeThreadId);
    const next = place ? threads[place - 1] : threads.at(index < 0 ? 0 : Math.min(Math.max(index + step, 0), threads.length - 1));
    event.preventDefault();
    if (next && next.id !== activeThreadId) void openThread(next.id);
  };
}
