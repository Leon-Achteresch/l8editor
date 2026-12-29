import { z } from "zod";

export const MAX_NOTE_LENGTH = 220;
export const MAX_NOTES_PER_KIND = 25;
export const MAX_RELEASES = 20;
export const NOTE_KINDS = ["new", "improved", "fixed"] as const;
export const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const UNSAFE_TEXT = [
  /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/u,
  /[<>`|\\@]/,
  /:\/\//,
  /\]\s*\(/,
  /\bwww\./i,
  /#\d/,
  /\bGH-\d/i,
  /\b[\w-]+\.[a-z]{2,}\//i,
  /\b(?:https?|javascript|data|file|mailto|tel):/i,
  /\b[\w-]+\.(?:ai|app|biz|cc|ch|cloud|cn|co|com|de|dev|eu|gg|info|io|link|ly|me|net|online|org|ru|sh|shop|site|store|to|top|xyz)\b/i,
];

export function isSafeNoteText(text: string): boolean {
  return !UNSAFE_TEXT.some((pattern) => pattern.test(text));
}

export const noteTextSchema = z.string().trim().min(3).max(MAX_NOTE_LENGTH).refine(isSafeNoteText, "Links, markup and control characters are not allowed.");

const notesSchema = z.array(z.object({ de: noteTextSchema, en: noteTextSchema })).max(MAX_NOTES_PER_KIND);

export const releaseSchema = z.object({
  version: z.string().regex(STABLE_VERSION),
  date: z.iso.date(),
  new: notesSchema,
  improved: notesSchema,
  fixed: notesSchema,
}).refine((release) => NOTE_KINDS.some((kind) => release[kind].length > 0), "A release needs at least one note.");

export const releaseHistorySchema = z.array(releaseSchema).max(MAX_RELEASES);
