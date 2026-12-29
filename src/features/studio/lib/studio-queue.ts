import type { StudioDraft } from "../types/studio-draft";
import type { StudioData } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { EMPTY_DRAFT } from "./studio-drafts";

const NOTES_REQUEST = "Setz die Notizen um.";
const FILES_REQUEST = "Mach daraus ein Video.";
const LOOK_REQUEST = "Bau ein Video in diesem Stil.";
const TITLE_CHARS = 48;

function requestText(draft: StudioDraft) {
  const text = draft.text.trim();
  if (text) return text;
  if (draft.notes.length) return NOTES_REQUEST;
  return draft.reference || (draft.styles.length && !draft.files.length) ? LOOK_REQUEST : FILES_REQUEST;
}

export function draftMessage(draft: StudioDraft): StudioQueuedMessage {
  const { files, images, reference, plan, media, notes, styles, layers } = draft;
  return { id: crypto.randomUUID(), kind: "message", state: "planned", queuedAt: Date.now(), call: null, text: requestText(draft), context: { media, notes, styles, layers }, images, files, reference, plan };
}

export function answerMessage(call: string, text: string): StudioQueuedMessage {
  return { ...draftMessage(EMPTY_DRAFT), kind: "answer", call, text };
}

export function continueMessage(note = ""): StudioQueuedMessage {
  return { ...draftMessage(EMPTY_DRAFT), kind: "continue", text: note };
}

export function returnedDraft(message: StudioQueuedMessage, typed: StudioDraft = EMPTY_DRAFT): StudioDraft {
  const { context, files, images, reference, plan } = message;
  return {
    text: [message.text, typed.text].filter((text) => text.trim()).join("\n\n"),
    files: [...files, ...typed.files.filter((file) => !files.includes(file))],
    images: [...images, ...typed.images],
    media: [...context.media, ...typed.media.filter((media) => !context.media.some((known) => known.item === media.item))],
    notes: [...context.notes, ...typed.notes.filter((note) => !context.notes.some((known) => known.id === note.id))],
    styles: [...context.styles, ...typed.styles.filter((style) => !context.styles.some((known) => known.id === style.id))],
    layers: [...context.layers, ...typed.layers.filter((layer) => !context.layers.some((known) => known.comp === layer.comp && known.layer === layer.layer))],
    reference: typed.reference ?? reference,
    plan: plan || typed.plan,
  };
}

export function messageTitle({ text, files }: StudioQueuedMessage) {
  const file = files.at(0)?.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "");
  return shortTitle(file && [FILES_REQUEST, LOOK_REQUEST].includes(firstLine(text)) ? file : text);
}

function firstLine(text: string) {
  return text.split("\n").find((part) => part.trim())?.trim() ?? "";
}

export function shortTitle(text: string) {
  const title = firstLine(text);
  if (title.length <= TITLE_CHARS) return title || "Neues Video";
  const cut = title.slice(0, TITLE_CHARS);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), TITLE_CHARS / 2)).trimEnd()} …`;
}

function waitingSince(thread: StudioThread) {
  return Math.min(...thread.queue.filter((message) => message.state === "planned").map((message) => message.queuedAt));
}

export function plannedMessage(thread: StudioThread) {
  return thread.queue.find((message) => message.state === "planned") ?? null;
}

export function nextThread({ threads }: StudioData): StudioThread | null {
  const ready = Object.values(threads).filter(plannedMessage);
  return ready.toSorted((left, right) => waitingSince(left) - waitingSince(right)).at(0) ?? null;
}

export function heldQueue(queue: StudioQueuedMessage[], running: string | null = null): StudioQueuedMessage[] {
  return queue.map((message) => message.state === "planned" && message.id !== running ? { ...message, state: "stopped" } : message);
}

export function resumedQueue(queue: StudioQueuedMessage[]): StudioQueuedMessage[] {
  return queue.map((message) => message.state === "stopped" || message.state === "failed" ? { ...message, state: "planned" } : message);
}

export function movedMessage(queue: StudioQueuedMessage[], id: string, by: number, running: string | null = null): StudioQueuedMessage[] {
  const from = queue.findIndex((message) => message.id === id);
  const to = from + by;
  const first = running !== null && queue.at(0)?.id === running ? 1 : 0;
  if (from < first || to < first || to >= queue.length) return queue;
  const rest = queue.toSpliced(from, 1);
  return rest.toSpliced(to, 0, queue[from]);
}
