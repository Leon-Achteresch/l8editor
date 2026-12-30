import { CONTINUE_REQUEST, NOTE_LABELS } from "@/features/ai-chat/lib/chat-notes";
import { supersededBy } from "@/features/ai-chat/lib/guide-card";
import type { ChatMessage, ContentBlock, ToolResultBlock, Transcript } from "@/features/ai-chat/types/ai-chat";
import type { StudioContext } from "../types/studio-context";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { contextText, hasContext } from "./studio-context-block";
import { threadCard } from "./studio-card";
import { ASK_USER_TOOL } from "./studio-tools";

export const RESTARTED_NOTE = "[Hinweis von l8editor: Deine Antwort wurde durch einen Neustart unterbrochen. Lies den Stand neu und mach weiter.]";
export const SPEECH_NOTE = "[Hinweis von l8editor: Das Sprachmodell ist jetzt geladen. Führe die letzte Bitte des Nutzers jetzt vollständig aus.]";
const RESUMED_LABELS: ReadonlyMap<string, string> = new Map([[RESTARTED_NOTE, "Nach dem Neustart fortgesetzt"], [SPEECH_NOTE, "Sprachmodell geladen"]]);
export const LOST_IMAGE = "[Bild aus einer früheren Sitzung]";
const UNANSWERED = "Der Nutzer beantwortet die Fragen nicht und schreibt stattdessen die folgende Nachricht.";
const LOST_RESULT = "Unterbrochen, bevor ein Ergebnis kam.";
export const BROKEN_OFF: ReadonlySet<string> = new Set([LOST_RESULT, "Vom Nutzer abgebrochen."]);
const ORIGINAL = 0;
const RESTORED = /^\[Hinweis von l8editor: Der Nutzer hat Version (\d+) zurückgeholt\./;

export function restoredNote(version: number) {
  return `[Hinweis von l8editor: Der Nutzer hat Version ${version} zurückgeholt. Lies den Stand neu.]`;
}

export function versionName(version: number) {
  return version === ORIGINAL ? "Ausgangsstand" : `Version ${version}`;
}

export function restoredVersion(text: string): number | null {
  const number = RESTORED.exec(text)?.[1];
  return number === undefined ? null : Number(number);
}

export function noteLabel(text: string): string | null {
  const resumed = RESUMED_LABELS.get(text);
  if (resumed) return resumed;
  const restored = restoredVersion(text);
  return restored !== null ? `${versionName(restored)} zurückgeholt` : NOTE_LABELS.get(text) ?? null;
}

export function endsConversation(message: ChatMessage) {
  return message.content.some((block) => block.type === "text" && !RESUMED_LABELS.has(block.text) && noteLabel(block.text) !== null);
}

function leftOpen(thread: StudioThread): ToolResultBlock[] {
  const card = threadCard(thread);
  if (!card) return [];
  const content = card.name === ASK_USER_TOOL ? UNANSWERED : supersededBy(card);
  return [{ type: "tool_result", tool_use_id: card.id, content }];
}

export function noted(thread: StudioThread, note: string): Transcript {
  const { messages, pendingResults } = thread.transcript;
  const content: ContentBlock[] = [...pendingResults, ...leftOpen(thread), { type: "text", text: note }];
  return { ...thread.transcript, messages: [...messages, { role: "user", content }], pendingResults: [] };
}

function continued(thread: StudioThread, note: string): ChatMessage[] {
  const { messages, pendingResults } = thread.transcript;
  const last = messages.at(-1);
  if (last?.role !== "user") return [...messages, { role: "user", content: [...pendingResults, ...leftOpen(thread), { type: "text", text: note || CONTINUE_REQUEST }] }];
  if (!note || last.content.every((block) => block.type !== "tool_result")) return messages;
  return [...messages.slice(0, -1), { ...last, content: [...last.content, { type: "text", text: note }] }];
}

export function askedMessages(thread: StudioThread, message: StudioQueuedMessage, context: StudioContext, restarted: boolean): ChatMessage[] {
  const { messages, pendingResults } = thread.transcript;
  if (message.kind === "continue") return continued(thread, message.text || (restarted ? RESTARTED_NOTE : ""));
  const reply = (...content: ContentBlock[]): ChatMessage => ({ role: "user", content: [...pendingResults, ...content] });
  if (message.kind === "answer" && message.call && threadCard(thread)?.id === message.call) {
    return [...messages, reply({ type: "tool_result", tool_use_id: message.call, content: message.text })];
  }
  const { reference, images, text } = message;
  return [...messages, reply(
    ...leftOpen(thread),
    ...(hasContext(context) ? [{ type: "text" as const, text: contextText(context) }] : []),
    ...images,
    ...(reference?.image ? [reference.image] : []),
    ...(reference ? [{ type: "text" as const, text: reference.text }] : []),
    { type: "text", text },
  )];
}

export function withoutLooseEnds(transcript: Transcript): Transcript {
  const messages = [...transcript.messages];
  const index = messages.findLastIndex((message) => message.role === "assistant");
  const answered = new Set([...messages.slice(index + 1).flatMap((message) => message.content), ...transcript.pendingResults].flatMap((block) => block.type === "tool_result" ? [block.tool_use_id] : []));
  const lost = (messages[index]?.content ?? []).flatMap((block): ToolResultBlock[] => block.type === "tool_use" && !answered.has(block.id)
    ? [{ type: "tool_result", tool_use_id: block.id, content: LOST_RESULT, is_error: true }] : []);
  if (!lost.length) return transcript;
  const results = messages[index + 1];
  if (!results) return { ...transcript, pendingResults: [...transcript.pendingResults, ...lost] };
  messages[index + 1] = { ...results, content: [...lost, ...results.content] };
  return { ...transcript, messages };
}
