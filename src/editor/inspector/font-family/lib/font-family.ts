import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import type { FontFamilyTarget } from "../types/font-family";

const id = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const name = z.string().min(1).max(512);
export const fontFamilyPlanSchema = z.object({
  comp: id, layer: id, prop: id, revision: id, keys: id.max(200), documents: id.min(1).max(201),
  sources: z.array(z.object({ id, family: z.string(), style: z.string(), records: id.min(1).max(4096) }).strict()).min(1).max(32),
  families: z.array(z.object({ family: name, styles: z.array(name).min(1) })).min(1),
}).strict().refine(plan => plan.documents === plan.keys + 1 && plan.sources.every((source, index) => source.id === index)
  && new Set(plan.sources.map(source => JSON.stringify([source.family, source.style]))).size === plan.sources.length
  && plan.sources.reduce((sum, source) => sum + source.records, 0) <= 4096
  && new Set(plan.families.map(family => family.family)).size === plan.families.length
  && plan.families.every(family => new Set(family.styles).size === family.styles.length));

export async function readFontFamilyPlan(target: FontFamilyTarget) {
  try {
    const plan = fontFamilyPlanSchema.safeParse(await engineCall("text.fontFamilyPlan", { ...target }));
    if (!plan.success) throw new Error("Schriftzuordnung ist unvollständig oder ungültig.");
    if (plan.data.comp !== target.comp || plan.data.layer !== target.layer || plan.data.prop !== target.prop) throw new Error("Textebene ist nicht mehr aktuell.");
    return plan.data;
  } catch (cause) { throw cause instanceof Error ? cause : new Error(typeof cause === "string" && cause.trim() ? cause : "Schriftinventar konnte nicht gelesen werden."); }
}
