import { z } from "zod";
import type { TextStyle } from "../types/text-style-fields";

export const textDirectionSchema = z.enum(["Ltr", "Rtl"]);

const textStyleSchema = z.object({ style: z.string().optional(), fill: z.array(z.number()).min(3).optional() });

export const textDocumentSchema = z.object({
  text: z.string(),
  font: z.string().optional(),
  style: z.string().optional(),
  fill: z.array(z.number()).min(3).optional(),
  runs: z.array(z.object({ style: textStyleSchema.passthrough().optional() }).passthrough()).optional(),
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

function changeEachStyle(draft: string, change: (style: TextStyle) => TextStyle) {
  const document = readTextDocumentDraft(draft);
  if (!document) return draft;
  const runs = document.runs?.map((run) => ({ ...run, style: { ...run.style, ...change(run.style ?? {}) } }));
  return JSON.stringify({ ...document, ...change(document), ...(runs && { runs }) });
}

export function changeTextFont(draft: string, font: string, styles: string[]) {
  return changeEachStyle(draft, ({ style = "Regular" }) => ({ font, style: matchingStyle(styles, style) }));
}

export function changeTextCut(draft: string, style: string) {
  return changeEachStyle(draft, () => ({ style }));
}

export function changeTextColor(draft: string, color: number[]) {
  const next = changeEachStyle(draft, ({ fill }) => ({ fill: [...color, fill?.[3] ?? 1] }));
  const document = readTextDocumentDraft(next);
  return document ? JSON.stringify({ ...document, apply_fill: true }) : draft;
}

export function withCurrent(values: string[], current: string) {
  return values.includes(current) ? values : [current, ...values];
}

export function matchingStyle(styles: string[], wanted: string) {
  if (!styles.length || styles.includes(wanted)) return wanted;
  return styles.includes("Regular") ? "Regular" : styles[0];
}
