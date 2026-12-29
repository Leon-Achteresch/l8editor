import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { useAiActivityStore } from "@/stores/ai-activity-store";
import { useProjectStore } from "@/stores/project-store";
import { cancelAgentTurn, sendAgentTurn, undoAnswer, undoneAnswers } from "../lib/ai-chat-client";
import { pendingCard } from "../lib/chat-cards";
import { CANCELLED, CONTINUE_REQUEST } from "../lib/chat-notes";
import { messagesToKeep, withChangedNote, withUndoStates } from "../lib/chat-undo";
import { isLongTalk } from "../lib/long-talk";
import { guideProgress, supersededBy } from "../lib/guide-card";
import { historyAfter } from "../lib/finished-turn";
import { deleteTranscript, loadTranscript, saveTranscript } from "../lib/transcript-client";
import { applyTurnEvent, EMPTY_ANSWER } from "../lib/turn-events";
import type { ChatError, ChatMessage, ContentBlock, Conversation, ImageBlock, LiveAnswer, RunningAnswer, TextBlock } from "../types/ai-chat";
import type { AiTarget } from "../types/ai-profile";
import type { AnswerMode } from "../types/answer-mode";

const EMPTY: Conversation = { messages: [], pendingResults: [], answers: [], stale: false, local: false, project: null };

function firstLine(reason: unknown, fallback: string) {
  return errorMessage(reason, fallback).split("\n")[0];
}

function logFailure(what: string) {
  return (reason: unknown) => console.error(what, reason);
}

export function useAiChat(target: AiTarget | null, mode: AnswerMode) {
  const path = useProjectStore((state) => state.path);
  const epoch = useProjectStore((state) => state.epoch);
  const revision = useProjectStore((state) => state.revision);
  const userEpoch = useProjectStore((state) => state.userEpoch);
  const [conversation, setConversation] = useState<Conversation>(EMPTY);
  const [live, setLive] = useState<LiveAnswer | null>(null);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const running = useRef<RunningAnswer | null>(null);
  const answeredEpoch = useRef<number | null>(null);
  const { messages, pendingResults, answers, local, project } = conversation;
  const busy = live !== null;
  const card = pendingCard(messages, pendingResults);
  const current = project?.path === path && project.epoch === epoch;
  const staysLocal = local && target !== null && !target.local;
  const studioRunning = useAiActivityStore((state) => state.owner === "studio");

  function abandon(savePath: string | null = null) {
    const answer = running.current;
    running.current = null;
    if (!answer) return;
    answer.savePath = savePath;
    cancelAgentTurn(answer.id).catch(logFailure("Die Antwort ließ sich nicht abbrechen."));
  }

  function clear(savePath: string | null = null) {
    abandon(savePath);
    setConversation({ ...EMPTY, project: { path, epoch } });
    setLive(null);
    setStopping(false);
    setError(null);
  }

  useEffect(() => () => abandon(), []);

  useEffect(() => {
    if (current) return;
    const renamed = project?.epoch === epoch;
    const reloaded = path !== null && project?.path === path;
    const openedByAgent = userEpoch !== epoch && (running.current !== null || answeredEpoch.current === epoch);
    if (messages.length && (renamed || reloaded || openedByAgent)) {
      if (!renamed && !openedByAgent) stop();
      setConversation((latest) => ({ ...latest, project: { path, epoch }, messages: renamed ? latest.messages : messagesToKeep(latest), answers: renamed ? latest.answers : [] }));
      return;
    }
    clear(project?.path ?? null);
    if (!path) return;
    loadTranscript(path).then(
      (transcript) => setConversation((latest) => {
        const wanted = latest.project?.path === path && latest.project.epoch === epoch && !latest.messages.length;
        return transcript && wanted ? { ...latest, ...transcript } : latest;
      }),
      logFailure("Der Chatverlauf konnte nicht geladen werden."),
    );
  }, [current, project, epoch, userEpoch, path, messages.length]);

  useEffect(() => {
    if (!current || busy || !path || !messages.length) return;
    saveTranscript(path, { messages: messagesToKeep(conversation), pendingResults, local }).catch(logFailure("Der Chatverlauf konnte nicht gespeichert werden."));
  }, [current, busy, path, conversation]);

  const undoable = !busy && answers.length > 0;
  useEffect(() => {
    if (!undoable) return;
    let active = true;
    undoneAnswers().then(
      (undone) => {
        if (active) setConversation((latest) => withUndoStates(latest, undone));
      },
      logFailure("Der Stand der Antworten konnte nicht gelesen werden."),
    );
    return () => { active = false; };
  }, [undoable, revision]);

  async function advance(asked: ChatMessage[]) {
    if (!target || staysLocal || busy || !useAiActivityStore.getState().begin("chat")) return;
    const next = conversation.stale ? withChangedNote(asked) : asked;
    const answer: RunningAnswer = { id: crypto.randomUUID(), savePath: null };
    const isRunning = () => running.current === answer;
    const nowLocal = local || target.local;
    running.current = answer;
    setConversation((latest) => ({ ...latest, messages: next, pendingResults: [], stale: false, local: nowLocal }));
    setLive(EMPTY_ANSWER);
    setError(null);
    try {
      const turn = await sendAgentTurn(answer.id, target, next, { show: mode === "show", progress: guideProgress() }, (event) => {
        if (isRunning()) setLive((shown) => shown && applyTurnEvent(shown, event));
      });
      const history = historyAfter(next, turn);
      if (!isRunning()) {
        if (answer.savePath) saveTranscript(answer.savePath, { ...history, local: nowLocal }).catch(logFailure("Der Chatverlauf konnte nicht gespeichert werden."));
        return;
      }
      answeredEpoch.current = turn.projectEpoch;
      const finished = { id: answer.id, end: next.length + turn.messages.length - 1, undone: false };
      setConversation((latest) => ({ ...latest, ...history, answers: turn.undoable ? [...latest.answers, finished] : latest.answers }));
      setError(turn.error && turn.error !== CANCELLED ? { message: turn.error, retry: true } : null);
    } catch (reason) {
      if (isRunning()) setError({ message: firstLine(reason, "Anfrage fehlgeschlagen."), retry: true });
    } finally {
      if (running.current === null || isRunning()) useAiActivityStore.getState().end("chat");
      if (isRunning()) {
        running.current = null;
        setLive(null);
        setStopping(false);
      }
    }
  }

  function reply(...content: ContentBlock[]): ChatMessage {
    return { role: "user", content: [...pendingResults, ...content] };
  }

  function send(text: string, attachments: (ImageBlock | TextBlock)[] = []) {
    const superseded: ContentBlock[] = card ? [{ type: "tool_result", tool_use_id: card.id, content: supersededBy(card) }] : [];
    void advance([...messages, reply(...superseded, ...attachments, { type: "text", text })]);
  }

  function answerCard(id: string, content: string) {
    void advance([...messages, reply({ type: "tool_result", tool_use_id: id, content })]);
  }

  function stop() {
    if (!running.current) return;
    setStopping(true);
    cancelAgentTurn(running.current.id).catch((reason: unknown) => {
      setStopping(false);
      setError({ message: firstLine(reason, "Die Antwort ließ sich nicht abbrechen."), retry: false });
    });
  }

  async function undo(id: string) {
    setError(null);
    try {
      await undoAnswer(id);
      setConversation((latest) => withUndoStates(latest, { [id]: true }));
    } catch (reason) {
      setError({ message: firstLine(reason, "Die Antwort konnte nicht zurückgenommen werden."), retry: false });
    }
  }

  function retry() {
    if (messages.at(-1)?.role === "user") void advance(messages);
    else if (messages.length) send(CONTINUE_REQUEST);
  }

  function reset() {
    clear();
    if (path) deleteTranscript(path).catch(logFailure("Der Chatverlauf konnte nicht gelöscht werden."));
  }

  return {
    messages: live ? [...messages, ...live.messages] : messages,
    liveText: live?.text ?? "",
    long: target !== null && !target.local && isLongTalk(messages),
    pendingResults, answers, pendingCardId: busy ? null : card?.id ?? null,
    ready: target !== null && !staysLocal && !studioRunning, staysLocal, studioRunning, busy, stopping, error,
    send, answerCard, stop, undo, retry, reset,
  };
}
