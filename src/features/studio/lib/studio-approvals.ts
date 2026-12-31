import { CONFIRM_EVENT, confirmRequestSchema } from "@/features/ai-chat/lib/confirm-schema";
import type { StudioRead, StudioUpdate } from "../types/studio-state";
import { createInbox } from "./studio-inbox";

export function createApprovalInbox(update: StudioUpdate, read: StudioRead, announce: (thread: string) => void) {
  return createInbox(CONFIRM_EVENT, (payload) => {
    const request = confirmRequestSchema.safeParse(payload);
    if (!request.success || request.data.origin === "mcp") return;
    const thread = request.data.thread ?? read().run?.thread;
    if (!thread) return;
    const { id, expires_in_ms } = request.data;
    update((state) => ({ approvals: [...state.approvals, { request: request.data, thread, expiresAt: Date.now() + expires_in_ms }] }));
    setTimeout(() => update((state) => ({ approvals: state.approvals.filter((approval) => approval.request.id !== id) })), expires_in_ms);
    announce(thread);
  });
}
