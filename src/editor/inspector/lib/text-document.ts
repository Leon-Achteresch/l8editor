import { z } from "zod";
import type { TextStylePatch } from "../types/text-style-fields";

export const textDirectionSchema = z.enum(["Ltr", "Rtl"]);

export const textDocumentSchema = z.object({
  text: z.string(),
  font: z.string().optional(),
  style: z.string().optional(),
  fill: z.array(z.number()).min(3).optional(),
  runs: z.array(z.object({ style: z.object({}).passthrough().optional() }).passthrough()).optional(),
  size: z.number().finite().positive().optional(),
  justify: z.enum(["Left", "Center", "Right", "JustifyLastLeft", "JustifyLastCenter", "JustifyLastRight", "JustifyAll"]).optional(),
  direction: textDirectionSchema.optional(),
  paragraphs: z.array(z.object({ direction: textDirectionSchema.optional() }).passthrough()).optional(),
}).passthrough();

export const textDocumentDraftSchema = textDocumentSchema.extend({ size: z.union([z.number().finite(), z.literal("")]).optional() });

export function readTextDocumentDraft(draft: string) {
  try {
    const result = textDocumentDraftSchema.safeParse(JSON.parse(draft));
    return result.success ? result.data : null;
  } catch { return null; }
}

export function changeTextStyle(draft: string, patch: TextStylePatch) {
  const document = readTextDocumentDraft(draft);
  if (!document) return draft;
  return JSON.stringify({ ...document, ...patch, ...(document.runs && { runs: document.runs.map((run) => ({ ...run, style: { ...run.style, ...patch } })) }) });
}

export function withCurrent(values: string[], current: string) {
  return values.includes(current) ? values : [current, ...values];
}

export function matchingStyle(styles: string[], wanted: string) {
  if (!styles.length || styles.includes(wanted)) return wanted;
  return styles.includes("Regular") ? "Regular" : styles[0];
}
