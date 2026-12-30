import { isCardTool } from "@/features/ai-chat/lib/chat-cards";
import { CONTINUE_REQUEST } from "@/features/ai-chat/lib/chat-notes";
import { isReferenceText, referenceLabel } from "@/features/ai-chat/reference/lib/reference-message";
import type { ChatMessage, ImageBlock, ToolResultBlock, ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import { isContextText, readContext } from "../../lib/studio-context-block";
import { LOST_IMAGE, noteLabel, restoredVersion } from "../../lib/studio-messages";
import { exportSchema, parsedResult, savedStyleSchema, suggestionSchema } from "../../lib/studio-tool-schemas";
import { ASK_USER_TOOL, DELEGATE_TOOL, EXPORT_TOOL, SAVE_STYLE_TOOL, SKILL_TOOL, TASKS_TOOL } from "../../lib/studio-tools";
import type { StudioAnswer, StudioQueuedMessage, StudioThread, StudioVersion } from "../../types/studio-thread";
import type { StudioRequest, StudioTurnChunk, StudioTurnItem, StudioTurnModel, StudioWorkEntry } from "../types/studio-turn-model";

const CONTINUED = "Fortgesetzt";
export const STOPPED_LABEL = "Gestoppt";

function textsOf(message: ChatMessage) {
  return message.content.flatMap((block) => block.type === "text" ? [block.text] : []);
}

function noteOf(text: string) {
  return text === CONTINUE_REQUEST ? CONTINUED : noteLabel(text);
}

export function isStudioCard(name: string) {
  return name === ASK_USER_TOOL || isCardTool(name);
}

function answersCard(message: ChatMessage, cards: ReadonlySet<string>) {
  return message.content.some((block) => block.type === "tool_result" && cards.has(block.tool_use_id));
}

function startsTurn(message: ChatMessage, cards: ReadonlySet<string>) {
  if (message.role !== "user") return false;
  const texts = textsOf(message);
  if (texts.some((text) => noteOf(text) === STOPPED_LABEL)) return false;
  return texts.length > 0 || message.content.some((block) => block.type === "image") || answersCard(message, cards);
}

export function turnChunks(messages: ChatMessage[]): StudioTurnChunk[] {
  const cards = new Set<string>();
  const chunks: StudioTurnChunk[] = [];
  messages.forEach((message, index) => {
    if (startsTurn(message, cards) || !chunks.length) chunks.push({ start: index, messages: [message] });
    else chunks[chunks.length - 1].messages.push(message);
    for (const block of message.content) if (block.type === "tool_use" && isStudioCard(block.name)) cards.add(block.id);
  });
  return chunks;
}

export function resultsOf(messages: ChatMessage[], pending: ToolResultBlock[]): ReadonlyMap<string, ToolResultBlock> {
  return new Map([...messages.flatMap((message) => message.content), ...pending].flatMap((block) => block.type === "tool_result" ? [[block.tool_use_id, block] as const] : []));
}

export function requestIn(message: ChatMessage | undefined): StudioRequest | null {
  if (message?.role !== "user") return null;
  const texts = textsOf(message);
  const contextBlock = texts.find(isContextText);
  const reference = texts.find(isReferenceText);
  const words = texts.filter((text) => text !== contextBlock && text !== reference && text !== LOST_IMAGE && noteOf(text) === null);
  const images = message.content.filter((block): block is ImageBlock => block.type === "image");
  if (!words.length && !images.length && !contextBlock && !reference) return null;
  return {
    text: words.join("\n\n"), context: contextBlock ? readContext(contextBlock) : null, images,
    lostImages: texts.filter((text) => text === LOST_IMAGE).length, files: [], reference: reference ? referenceLabel(reference) : null,
  };
}

export function queuedRequest({ kind, text, context, images, files, reference }: StudioQueuedMessage): StudioRequest | null {
  if (kind !== "message") return null;
  return { text, context, images, lostImages: 0, files, reference: reference ? referenceLabel(reference.text) : null };
}

function outcomeItems(call: ToolUseBlock, result: ToolResultBlock | undefined): StudioTurnItem[] {
  if (!result || result.is_error) return [];
  if (call.name === EXPORT_TOOL) {
    const exported = exportSchema.safeParse(parsedResult(result.content));
    if (!exported.success) return [];
    const { path, width, height, seconds, bytes } = exported.data;
    return [{ kind: "export", key: `export-${call.id}`, exported: { path, width: width ?? null, height: height ?? null, seconds: seconds ?? null, bytes: bytes ?? null } }];
  }
  if (call.name !== SAVE_STYLE_TOOL) return [];
  const style = savedStyleSchema.safeParse(parsedResult(result.content));
  return style.success ? [{ kind: "style", key: `style-${call.id}`, name: style.data.name }] : [];
}

function addWork(items: StudioTurnItem[], entry: StudioWorkEntry) {
  const last = items.at(-1);
  if (last?.kind === "work") items[items.length - 1] = { ...last, entries: [...last.entries, entry] };
  else items.push({ kind: "work", key: `work-${entry.key}`, entries: [entry] });
}

function rawItems({ start, messages }: StudioTurnChunk, results: ReadonlyMap<string, ToolResultBlock>) {
  const items: StudioTurnItem[] = [];
  const outcomes: StudioTurnItem[] = [];
  messages.forEach((message, offset) => {
    message.content.forEach((block, part) => {
      const key = `${start + offset}-${part}`;
      if (block.type === "text" && message.role === "user") {
        const note = noteOf(block.text);
        if (note !== null) items.push({ kind: "note", key, text: note });
      } else if (block.type === "text" && block.text.trim()) items.push({ kind: "text", key, text: block.text });
      if (block.type !== "tool_use" || block.name === TASKS_TOOL) return;
      const result = results.get(block.id);
      const suggestion = block.name === SKILL_TOOL ? suggestionSchema.safeParse(block.input) : null;
      if (suggestion?.success) { items.push({ kind: "suggestion", key: block.id, source: suggestion.data.suggest, reason: suggestion.data.reason }); return; }
      if (block.name === DELEGATE_TOOL) { items.push({ kind: "agents", key: block.id, call: block, result }); return; }
      if (isStudioCard(block.name)) items.push({ kind: "card", key: block.id, call: block, result });
      else addWork(items, { kind: "step", key: block.id, call: block, result });
      outcomes.push(...outcomeItems(block, result));
    });
  });
  return { items, outcomes };
}

function folded(items: StudioTurnItem[]): StudioTurnItem[] {
  const last = items.findLastIndex((item) => item.kind === "work");
  if (last < 0) return items;
  const entries = items.slice(0, last + 1).flatMap((item): StudioWorkEntry[] => item.kind === "work" ? item.entries : item.kind === "text" ? [{ kind: "say", key: item.key, text: item.text }] : []);
  const kept = items.filter((item, index) => index > last || (item.kind !== "work" && item.kind !== "text"));
  const notes = kept.filter((item) => item.kind === "note" && items.indexOf(item) < last);
  return [...notes, { kind: "work", key: `work-${entries[0].key}`, entries }, ...kept.filter((item) => !notes.includes(item))];
}

export function turnModel(chunk: StudioTurnChunk, results: ReadonlyMap<string, ToolResultBlock>, running: boolean, liveText = ""): StudioTurnModel {
  const { items, outcomes } = rawItems(chunk, results);
  if (liveText.trim()) items.push({ kind: "text", key: `${chunk.start + chunk.messages.length}-0`, text: liveText });
  return {
    key: `turn-${chunk.start}`, start: chunk.start, request: requestIn(chunk.messages[0]), running,
    items: running ? items : [...folded(items), ...outcomes], answer: null, versions: [],
  };
}

function withEnds(turn: StudioTurnModel, from: number, to: number, answers: StudioAnswer[], versions: StudioVersion[]): StudioTurnModel {
  const inside = ({ end }: { end: number }) => end > from && end <= to;
  return { ...turn, answer: answers.findLast(inside) ?? null, versions: versions.filter(inside) };
}

export function finishedTurns(thread: Pick<StudioThread, "transcript" | "answers" | "versions">, chunks: StudioTurnChunk[]): StudioTurnModel[] {
  const { messages, pendingResults } = thread.transcript;
  const results = resultsOf(messages, pendingResults);
  return chunks.map((chunk) => withEnds(turnModel(chunk, results, false), chunk.start, chunk.start + chunk.messages.length, thread.answers, thread.versions));
}

export function currentVersion({ transcript, versions }: Pick<StudioThread, "transcript" | "versions">): string | null {
  const restored = transcript.messages.findLastIndex((message) => textsOf(message).some((text) => restoredVersion(text) !== null));
  const newer = versions.findLast((version) => version.end > restored + 1);
  if (restored < 0 || newer) return (newer ?? versions.at(-1))?.id ?? null;
  const number = textsOf(transcript.messages[restored]).map(restoredVersion).find((found) => found !== null);
  return versions.find((version) => version.number === number)?.id ?? null;
}
