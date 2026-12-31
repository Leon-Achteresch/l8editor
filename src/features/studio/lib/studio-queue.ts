import type { StudioAiTarget } from "../types/studio-ai-target";
import type { StudioDraft } from "../types/studio-draft";
import type { StudioData } from "../types/studio-state";
import type { StudioQueuedMessage, StudioThread } from "../types/studio-thread";
import { EMPTY_DRAFT } from "./studio-drafts";
import { samePath } from "./studio-lists";
import { staysOnDevice } from "./studio-local-talk";
import { ownAnswers, runOf } from "./studio-runs";

const NOTES_REQUEST = "Setz die Notizen um.";
const FILES_REQUEST = "Mach daraus ein Video.";
const LOOK_REQUEST = "Bau ein Video in diesem Stil.";
const TITLE_CHARS = 48;
const PROMOTED_AT = 0;

function requestText(draft: StudioDraft) {
  const text = draft.text.trim();
  if (text) return text;
  if (draft.notes.length) return NOTES_REQUEST;
  return draft.reference || (draft.styles.length && !draft.files.length) ? LOOK_REQUEST : FILES_REQUEST;
}

export function draftMessage(draft: StudioDraft, provider: StudioAiTarget | null): StudioQueuedMessage {
  const { files, images, reference, plan, media, notes, styles, layers, skills, fonts } = draft;
  return { id: crypto.randomUUID(), kind: "message", state: provider ? "planned" : "stopped", provider, queuedAt: Date.now(), call: null, text: requestText(draft), context: { media, notes, styles, layers, skills, fonts }, images, files, reference, plan };
}

export function answerMessage(call: string, text: string, provider: StudioAiTarget | null): StudioQueuedMessage {
  return { ...draftMessage(EMPTY_DRAFT, provider), kind: "answer", call, text };
}

export function continueMessage(note: string, provider: StudioAiTarget): StudioQueuedMessage {
  return { ...draftMessage(EMPTY_DRAFT, provider), kind: "continue", text: note };
}

export function joinedDraft(first: StudioDraft, typed: StudioDraft): StudioDraft {
  return {
    text: [first.text, typed.text].filter((text) => text.trim()).join("\n\n"),
    files: [...first.files, ...typed.files.filter((file) => !first.files.includes(file))],
    images: [...first.images, ...typed.images],
    media: [...first.media, ...typed.media.filter((media) => !first.media.some((known) => known.item === media.item))],
    notes: [...first.notes, ...typed.notes.filter((note) => !first.notes.some((known) => known.id === note.id))],
    styles: [...first.styles, ...typed.styles.filter((style) => !first.styles.some((known) => known.id === style.id))],
    layers: [...first.layers, ...typed.layers.filter((layer) => !first.layers.some((known) => known.comp === layer.comp && known.layer === layer.layer))],
    skills: [...first.skills, ...typed.skills.filter((skill) => !first.skills.some((known) => known.name === skill.name))],
    fonts: [...first.fonts, ...typed.fonts.filter((font) => !first.fonts.some((known) => known.family === font.family))],
    reference: typed.reference ?? first.reference,
    plan: first.plan || typed.plan,
  };
}

export function returnedDraft({ text, context, files, images, reference, plan }: StudioQueuedMessage, typed: StudioDraft = EMPTY_DRAFT): StudioDraft {
  return joinedDraft({ text, ...context, files, images, reference, plan }, typed);
}

export function withoutFailed(thread: StudioThread, typed: StudioDraft): { thread: StudioThread; draft: StudioDraft } {
  const failed = thread.queue.filter((message) => message.state === "failed" && message.kind === "message");
  return {
    thread: { ...thread, queue: thread.queue.filter((message) => !failed.includes(message)) },
    draft: failed.reduceRight((draft, message) => returnedDraft(message, draft), typed),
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
  return thread.queue.find((message) => message.state === "planned" && message.provider !== null) ?? null;
}

export function projectIsBusy(state: StudioData, project: string | null) {
  return project !== null && ownAnswers(state).some((run) => samePath(state.threads[run.thread]?.project ?? null, project));
}

export function nextThread(state: StudioData, resting: ReadonlySet<string> = new Set()): StudioThread | null {
  const ready = Object.values(state.threads).filter((thread) => plannedMessage(thread) && !resting.has(thread.id) && !runOf(state, thread.id) && !projectIsBusy(state, thread.project));
  return ready.toSorted((left, right) => waitingSince(left) - waitingSince(right)).at(0) ?? null;
}

export function heldQueue(queue: StudioQueuedMessage[], running: string | null = null): StudioQueuedMessage[] {
  return queue.map((message) => message.state === "planned" && message.id !== running ? { ...message, state: "stopped" } : message);
}

export function promotedQueue(queue: StudioQueuedMessage[], id: string, provider: StudioAiTarget): StudioQueuedMessage[] {
  const now = queue.flatMap((message): StudioQueuedMessage[] => message.id === id ? [{ ...message, state: "planned", provider, queuedAt: PROMOTED_AT }] : []);
  const others = queue.filter((message) => message.id !== id);
  const first = others.at(0)?.state === "running" ? 1 : 0;
  return others.toSpliced(first, 0, ...now);
}

export function promotedFirst(queue: StudioQueuedMessage[]): StudioQueuedMessage[] {
  const promoted = queue.find((message) => message.state === "planned" && message.queuedAt === PROMOTED_AT);
  return promoted ? [promoted, ...queue.filter((message) => message !== promoted)] : queue;
}

export function resumedQueue(queue: StudioQueuedMessage[], provider: StudioAiTarget): StudioQueuedMessage[] {
  return queue.map((message) => (message.state === "stopped" || message.state === "failed") && !staysOnDevice(message, provider) ? { ...message, state: "planned", provider } : message);
}

export function heldAfterFailure(queue: StudioQueuedMessage[]): StudioQueuedMessage[] {
  return queue.map((message) => message.state === "failed" ? { ...message, state: "stopped" } : message);
}

export function sharedQueue(queue: StudioQueuedMessage[], provider: StudioAiTarget): StudioQueuedMessage[] {
  return queue.map((message) => message.state === "failed" ? { ...message, state: "planned", provider } : message.state === "stopped" ? { ...message, provider } : message);
}

export function movedMessage(queue: StudioQueuedMessage[], id: string, by: number, running: string | null = null): StudioQueuedMessage[] {
  const from = queue.findIndex((message) => message.id === id);
  const to = from + by;
  const first = running !== null && queue.at(0)?.id === running ? 1 : 0;
  if (from < first || to < first || to >= queue.length) return queue;
  const rest = queue.toSpliced(from, 1);
  return rest.toSpliced(to, 0, queue[from]);
}
