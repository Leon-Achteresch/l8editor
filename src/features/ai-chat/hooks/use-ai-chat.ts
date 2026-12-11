import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { sendAgentTurn, undoAnswer } from "../lib/ai-chat-client";
import { openIssueDraft } from "../lib/issue-link";
import { DRAFT_ISSUE_TOOL } from "../lib/issue-prompt";
import type { AgentAnswer, ChatMessage, ContentBlock, IssueDraft, ToolResultBlock, ToolUseBlock } from "../types/ai-chat";
import type { AiTarget } from "../types/ai-profile";

const DISCARDED = "Vom Nutzer verworfen, nicht angelegt.";
const OPENED = "Der Entwurf ist im Browser auf GitHub geöffnet. Der Nutzer sendet ihn dort selbst ab.";
const SUPERSEDED = "Nicht angelegt. Der Nutzer antwortet stattdessen mit der folgenden Nachricht.";

function pendingDraft(messages: ChatMessage[]) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return null;
  return last.content.find((block): block is ToolUseBlock => block.type === "tool_use" && block.name === DRAFT_ISSUE_TOOL) ?? null;
}

export function useAiChat(target: AiTarget | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingResults, setPendingResults] = useState<ToolResultBlock[]>([]);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [answers, setAnswers] = useState<AgentAnswer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const pending = pendingDraft(messages);

  async function advance(next: ChatMessage[]) {
    if (!target) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setMessages(next);
    setPendingResults([]);
    setBusy(true);
    setError(null);
    try {
      const id = crypto.randomUUID();
      const turn = await sendAgentTurn(id, target, next, controller.signal);
      if (controller.signal.aborted) return;
      const answered = [...next, ...turn.messages];
      setMessages(answered);
      setPendingResults(turn.pendingResults);
      if (turn.undoable) setAnswers((current) => [...current, { id, end: answered.length - 1 }]);
    } catch (reason) {
      if (!controller.signal.aborted) setError(errorMessage(reason, "Anfrage fehlgeschlagen.").split("\n")[0]);
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }

  function answer(...content: ContentBlock[]): ChatMessage {
    return { role: "user", content: [...pendingResults, ...content] };
  }

  function send(text: string) {
    const draft: ContentBlock[] = pending ? [{ type: "tool_result", tool_use_id: pending.id, content: SUPERSEDED }] : [];
    void advance([...messages, answer(...draft, { type: "text", text })]);
  }

  async function confirm(id: string, draft: IssueDraft) {
    setBusy(true);
    setError(null);
    try {
      const url = await openIssueDraft(draft);
      setIssues((current) => ({ ...current, [id]: url }));
      await advance([...messages, answer({ type: "tool_result", tool_use_id: id, content: OPENED })]);
    } catch (reason) {
      setError(errorMessage(reason, "Issue-Entwurf konnte nicht geöffnet werden."));
      setBusy(false);
    }
  }

  function discard(id: string) {
    void advance([...messages, answer({ type: "tool_result", tool_use_id: id, content: DISCARDED })]);
  }

  async function undo(id: string) {
    setError(null);
    try {
      await undoAnswer(id);
      setAnswers((current) => current.filter((answer) => answer.id !== id));
    } catch (reason) {
      setError(errorMessage(reason, "Die Antwort konnte nicht zurückgenommen werden."));
    }
  }

  function retry() {
    if (messages.at(-1)?.role === "user") void advance(messages);
  }

  function reset() {
    request.current?.abort();
    setMessages([]);
    setPendingResults([]);
    setIssues({});
    setAnswers([]);
    setBusy(false);
    setError(null);
  }

  return { messages, pendingResults, issues, answers, pendingId: pending?.id ?? null, ready: target !== null, busy, error, send, confirm, discard, undo, retry, reset };
}
