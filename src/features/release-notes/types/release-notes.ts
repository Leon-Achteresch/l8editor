import type { z } from "zod";
import type { NOTE_KINDS, releaseSchema } from "../lib/release-notes-schema";

export type NoteKind = (typeof NOTE_KINDS)[number];
export type Release = z.infer<typeof releaseSchema>;
export type NoteLanguage = "de" | "en";
