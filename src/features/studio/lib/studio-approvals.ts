import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CONFIRM_EVENT, confirmRequestSchema } from "@/features/ai-chat/lib/confirm-schema";
import type { StudioRead, StudioUpdate } from "../types/studio-state";

export function createApprovalInbox(update: StudioUpdate, read: StudioRead, announce: (thread: string) => void) {
  let listening: Promise<unknown> | null = null;

  function receive(payload: unknown) {
    const request = confirmRequestSchema.safeParse(payload);
    const thread = read().run?.thread;
    if (!request.success || request.data.origin === "mcp" || !thread) return;
    const { id, expires_in_ms } = request.data;
    update((state) => ({ approvals: [...state.approvals, { request: request.data, thread, expiresAt: Date.now() + expires_in_ms }] }));
    setTimeout(() => update((state) => ({ approvals: state.approvals.filter((approval) => approval.request.id !== id) })), expires_in_ms);
    announce(thread);
  }

  return {
    open: async () => {
      if (!isTauri()) return;
      listening ??= listen(CONFIRM_EVENT, (event) => receive(event.payload));
      try { await listening; }
      catch (cause) { listening = null; throw cause; }
    },
  };
}
