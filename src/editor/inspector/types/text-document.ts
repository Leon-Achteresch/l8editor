import type { z } from "zod";
import type { textDocumentDraftSchema, textDirectionSchema } from "../lib/text-document";

export type TextDocumentDraft = z.infer<typeof textDocumentDraftSchema>;
export type TextDirection = z.infer<typeof textDirectionSchema>;
export type TextDirectionChoice = TextDirection | "Mixed";
