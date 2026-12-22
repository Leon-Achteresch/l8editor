import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { useProjectStore } from "@/stores/project-store";
import { cancelAgentTurn, sendAgentTurn, undoAnswer } from "../lib/ai-chat-client";
import { pendingCard } from "../lib/chat-cards";
import { CANCELLED, CONTINUE_REQUEST, STOPPED_NOTE, SUPERSEDED } from "../lib/chat-notes";
import { noteMessage, withUndone } from "../lib/chat-undo";
import { deleteTranscript, loadTranscript, saveTranscript } from "../lib/transcript-client";
import { applyTurnEvent, EMPTY_ANSWER } from "../lib/turn-events";
import type { ChatMessage, ContentBlock, Conversation, ImageBlock, LiveAnswer } from "../types/ai-chat";
import type { AiTarget } from "../types/ai-profile";

const EMPTY: Conversation = { messages: [], pendingResults: [], answers: [], project: null, generation: null };

function firstLine(reason: unknown, fallback: string) {
  return errorMessage(reason, fallback).split("\n")[0];
}

export function useAiChat(target: AiTarget | null) {
  const { path, generation } = useProjectStore();
  const [conversation, setConversation] = useState<Conversation>(EMPTY);
  const [live, setLive] = useState<LiveAnswer | null>(null);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<string | null>(null);
  const { messages, pendingResults, answers } = conversation;
  const busy = live !== null;
  const card = pendingCard(messages);
  const project = `${generation}:${path ?? ""}`;

  function abandon() {
    const id = running.current;
    running.current = null;
    if (id) void cancelAgentTurn(id).catch((reason: unknown) => console.error("Die Antwort ließ sich nicht abbrechen.", reason));
  }

  function clear(next: Conversation) {
    abandon();
    setConversation(next);
    setLive(null);
    setStopping(false);
    setError(null);
  }

  useEffect(() => abandon, []);

  useEffect(() => {
    if (conversation.project === project) return;
    if (conversation.generation === generation && messages.length) {
      setConversation((latest) => ({ ...latest, project }));
      return;
    }
    clear({ ...EMPTY, project, generation });
    if (!path) return;
    loadTranscript(path).then(
      (transcript) => setConversation((latest) => transcript && latest.project === project && !latest.messages.length ? { ...latest, ...transcript } : latest),
      (reason: unknown) => console.error("Der Chatverlauf konnte nicht geladen werden.", reason),
    );
  }, [conversation.project, conversation.generation, messages.length, project, generation, path]);

  useEffect(() => {
    if (conversation.project !== project || busy || !path || !messages.length) return;
    saveTranscript(path, { messages, pendingResults }).catch((reason: unknown) => console.error("Der Chatverlauf konnte nicht gespeichert werden.", reason));
  }, [conversation.project, project, busy, path, messages, pendingResults]);

  async function advance(next: ChatMessage[]) {
    if (!target || busy) return;
    const id = crypto.randomUUID();
    running.current = id;
    setConversation((latest) => ({ ...latest, messages: next, pendingResults: [] }));
    setLive(EMPTY_ANSWER);
    setError(null);
    try {
      const turn = await sendAgentTurn(id, target, next, (event) => {
        if (running.current === id) setLive((answer) => answer && applyTurnEvent(answer, event));
      });
      if (running.current !== id) return;
      const answered = [...next, ...turn.messages];
      const answer = { id, end: answered.length - 1, undone: false };
      const cancelled = turn.error === CANCELLED;
      const kept = cancelled ? [...answered, noteMessage(STOPPED_NOTE)] : answered;
      setConversation((latest) => ({ ...latest, messages: kept, pendingResults: turn.pendingResults, answers: turn.undoable ? [...latest.answers, answer] : latest.answers }));
      setError(cancelled ? null : turn.error);
    } catch (reason) {
      if (running.current === id) setError(firstLine(reason, "Anfrage fehlgeschlagen."));
    } finally {
      if (running.current === id) {
        running.current = null;
        setLive(null);
        setStopping(false);
      }
    }
  }

  function reply(...content: ContentBlock[]): ChatMessage {
    return { role: "user", content: [...pendingResults, ...content] };
  }

  function send(text: string, attachments: ImageBlock[] = []) {
    const superseded: ContentBlock[] = card ? [{ type: "tool_result", tool_use_id: card.id, content: SUPERSEDED }] : [];
    void advance([...messages, reply(...superseded, ...attachments, { type: "text", text })]);
  }

  function answerCard(id: string, content: string) {
    void advance([...messages, reply({ type: "tool_result", tool_use_id: id, content })]);
  }

  function stop() {
    const id = running.current;
    if (!id) return;
    setStopping(true);
    cancelAgentTurn(id).catch((reason: unknown) => {
      setStopping(false);
      setError(firstLine(reason, "Die Antwort ließ sich nicht abbrechen."));
    });
  }

  async function undo(id: string) {
    setError(null);
    try {
      await undoAnswer(id);
      setConversation((latest) => withUndone(latest, id));
    } catch (reason) {
      setError(firstLine(reason, "Die Antwort konnte nicht zurückgenommen werden."));
    }
  }

  function retry() {
    if (messages.at(-1)?.role === "user") void advance(messages);
    else if (messages.length) send(CONTINUE_REQUEST);
  }

  function reset() {
    clear({ ...EMPTY, project, generation });
    if (path) deleteTranscript(path).catch((reason: unknown) => console.error("Der Chatverlauf konnte nicht gelöscht werden.", reason));
  }

  return {
    messages: live ? [...messages, ...live.messages] : messages,
    liveText: live?.text ?? "",
    pendingResults, answers, pendingCardId: busy ? null : card?.id ?? null,
    ready: target !== null, busy, stopping, error,
    send, answerCard, stop, undo, retry, reset,
  };
}
