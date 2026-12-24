import { isCardTool } from "./chat-cards";
import { REPORT_CONTEXT } from "@/features/feedback/lib/report-context";
import { CHANGED_NOTE, NOTE_LABELS } from "./chat-notes";
import { isReferenceText, referenceLabel } from "../reference/lib/reference-message";
import type { AgentAnswer, ChatMessage, ImageBlock, ToolUseBlock } from "../types/ai-chat";
import type { ChatEntry } from "../types/chat-entry";

function userEntry(message: ChatMessage, key: string): ChatEntry | null {
  const all = message.content.flatMap((block) => block.type === "text" ? [block.text] : []);
  const texts = all.filter((text) => !text.startsWith(REPORT_CONTEXT) && text !== CHANGED_NOTE);
  const note = NOTE_LABELS.get(texts.join("\n"));
  if (note) return { kind: "note", key, text: note };
  const images = message.content.filter((block): block is ImageBlock => block.type === "image");
  if (!texts.length && !images.length) return null;
  const reference = texts.find(isReferenceText);
  return { kind: "user", key, text: texts.filter((text) => text !== reference).join("\n\n"), images, report: all.some((text) => text.startsWith(REPORT_CONTEXT)), reference: reference ? referenceLabel(reference) : null };
}

function addCall(entries: ChatEntry[], call: ToolUseBlock) {
  const last = entries.at(-1);
  if (isCardTool(call.name)) entries.push({ kind: "card", key: call.id, call });
  else if (last?.kind === "steps") entries[entries.length - 1] = { ...last, calls: [...last.calls, call] };
  else entries.push({ kind: "steps", key: call.id, calls: [call] });
}

export function chatEntries(messages: ChatMessage[], answers: AgentAnswer[], liveText = ""): ChatEntry[] {
  const entries: ChatEntry[] = [];
  messages.forEach((message, index) => {
    if (message.role === "user") {
      const entry = userEntry(message, `user-${index}`);
      if (entry) entries.push(entry);
    } else message.content.forEach((block, part) => {
      if (block.type === "text" && block.text.trim()) entries.push({ kind: "text", key: `text-${index}-${part}`, text: block.text });
      if (block.type === "tool_use") addCall(entries, block);
    });
    const answer = answers.find((candidate) => candidate.end === index);
    if (answer) entries.push({ kind: "undo", key: answer.id, answer });
  });
  if (liveText.trim()) entries.push({ kind: "text", key: `text-${messages.length}-0`, text: liveText });
  return entries;
}
