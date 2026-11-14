import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { errorMessage } from "@/lib/error-message";
import { sendChat } from "../lib/anthropic";
import type { ChatMessage, CreatedIssue, IssueDraft, ToolUseBlock } from "../types/ai-chat";

const DISCARDED = "Vom Nutzer verworfen, nicht angelegt.";
const SUPERSEDED = "Nicht angelegt. Der Nutzer antwortet stattdessen mit der folgenden Nachricht.";

function pendingToolUse(messages: ChatMessage[]) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block): block is ToolUseBlock => block.type === "tool_use") ?? null;
}

function issueError(error: unknown) {
  return error instanceof ConvexError && typeof error.data === "string" ? error.data : "Issue konnte nicht angelegt werden.";
}

export function useAiChat(apiKey: string) {
  const createIssue = useAction(api.issues.create);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [issues, setIssues] = useState<Record<string, CreatedIssue>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const pending = pendingToolUse(messages);

  async function advance(next: ChatMessage[]) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setMessages(next);
    setBusy(true);
    setError(null);
    try {
      const content = await sendChat(apiKey, next, controller.signal);
      if (!controller.signal.aborted) setMessages([...next, { role: "assistant", content }]);
    } catch (reason) {
      if (!controller.signal.aborted) setError(errorMessage(reason, "Anfrage fehlgeschlagen.").split("\n")[0]);
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }

  function send(text: string) {
    const answer = pending ? [{ type: "tool_result" as const, tool_use_id: pending.id, content: SUPERSEDED }] : [];
    void advance([...messages, { role: "user", content: [...answer, { type: "text", text }] }]);
  }

  async function confirm(id: string, draft: IssueDraft) {
    setBusy(true);
    setError(null);
    try {
      const issue = await createIssue(draft);
      setIssues((current) => ({ ...current, [id]: issue }));
      await advance([...messages, { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: `Issue #${issue.number} angelegt: ${issue.url}` }] }]);
    } catch (reason) {
      setError(issueError(reason));
      setBusy(false);
    }
  }

  function discard(id: string) {
    void advance([...messages, { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: DISCARDED }] }]);
  }

  function retry() {
    if (messages.at(-1)?.role === "user") void advance(messages);
  }

  function reset() {
    request.current?.abort();
    setMessages([]);
    setIssues({});
    setBusy(false);
    setError(null);
  }

  return { messages, issues, pendingId: pending?.id ?? null, busy, error, send, confirm, discard, retry, reset };
}
