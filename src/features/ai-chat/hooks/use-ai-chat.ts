import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { sendChat } from "../lib/anthropic";
import { openIssueDraft } from "../lib/issue-link";
import type { ChatMessage, IssueDraft, ToolUseBlock } from "../types/ai-chat";

const DISCARDED = "Vom Nutzer verworfen, nicht angelegt.";
const OPENED = "Der Entwurf ist im Browser auf GitHub geöffnet. Der Nutzer sendet ihn dort selbst ab.";
const SUPERSEDED = "Nicht angelegt. Der Nutzer antwortet stattdessen mit der folgenden Nachricht.";

function pendingToolUse(messages: ChatMessage[]) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block): block is ToolUseBlock => block.type === "tool_use") ?? null;
}

export function useAiChat(apiKey: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [issues, setIssues] = useState<Record<string, string>>({});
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
      const url = await openIssueDraft(draft);
      setIssues((current) => ({ ...current, [id]: url }));
      await advance([...messages, { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: OPENED }] }]);
    } catch (reason) {
      setError(errorMessage(reason, "Issue-Entwurf konnte nicht geöffnet werden."));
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
