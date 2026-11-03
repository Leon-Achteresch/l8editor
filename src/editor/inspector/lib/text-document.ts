import { z } from "zod";

export const textDocumentSchema = z.object({
  text: z.string(),
  font: z.string().optional(),
  style: z.string().optional(),
  size: z.number().finite().positive().optional(),
  justify: z.enum(["Left", "Center", "Right", "JustifyLastLeft", "JustifyLastCenter", "JustifyLastRight", "JustifyAll"]).optional(),
}).passthrough();

const textDocumentDraftSchema = textDocumentSchema.extend({ size: z.union([z.number().finite(), z.literal("")]).optional() });

export function readTextDocumentDraft(draft: string) {
  try {
    const result = textDocumentDraftSchema.safeParse(JSON.parse(draft));
    return result.success ? result.data : null;
  } catch { return null; }
}
