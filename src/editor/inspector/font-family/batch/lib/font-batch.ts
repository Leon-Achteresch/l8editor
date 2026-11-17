import { z } from "zod";
import { errorMessage } from "@/lib/error-message";
import { engineCall } from "../../../../lib/engine";
import type { FontFamilyTarget } from "../../types/font-family";
import type { FontBatchChoice, FontBatchPlan } from "../types/font-batch";

const id = z.number().int().nonnegative().safe();
export const fontBatchTargetSchema = z.object({ comp: id, layer: id, prop: id }).strict();
const targets = z.array(fontBatchTargetSchema).min(1).max(32);
const choices = z.array(z.object({ source: id, style: z.string().min(1).nullable() }).strict()).min(1).max(64);
export const fontBatchPlanSchema = z.object({
  revision: id,
  targets: z.array(fontBatchTargetSchema.extend({ compName: z.string(), layerName: z.string(), keys: id.max(200), documents: id.min(1).max(201),
    sources: z.array(z.object({ source: id, records: id.min(1).max(4096) }).strict()).min(1).max(32), changedDocuments: id.max(201).optional(),
  })).min(1).max(32),
  sources: z.array(z.object({ id, family: z.string(), style: z.string(), records: id.min(1).max(32768), available: z.boolean() }).strict()).min(1).max(64),
  families: z.array(z.object({ family: z.string().min(1), styles: z.array(z.string().min(1)).min(1), origin: z.string(), variable: z.boolean(), nativeName: z.string().optional() }).strict()).min(1),
  mapping: z.object({ targetFamily: z.string().min(1), fontFamilyMap: choices,
    faces: z.array(z.object({ source: id, face: id, instance: id.nullable() }).strict()).max(64),
  }).strict().optional(),
  changedDocuments: id.optional(),
}).strict().superRefine((plan, ctx) => {
  const fail = () => ctx.addIssue({ code: "custom", message: "Widersprüchlicher Schriftplan." });
  if (new Set(plan.targets.map(t => `${t.comp}:${t.layer}`)).size !== plan.targets.length || plan.targets.some(t => t.documents !== t.keys+1)
    || plan.targets.reduce((sum,t) => sum+t.keys,0) > 1024 || plan.sources.reduce((sum,s) => sum+s.records,0) > 32768
    || plan.sources.some((s,i) => s.id !== i) || new Set(plan.sources.map(s => JSON.stringify([s.family,s.style]))).size !== plan.sources.length) fail();
  if (new Set(plan.families.map(f => f.family)).size !== plan.families.length
    || plan.families.some(f => new Set(f.styles).size !== f.styles.length)) fail();
  const counts = plan.sources.map(() => 0);
  for (const t of plan.targets) {
    if (new Set(t.sources.map(s => s.source)).size !== t.sources.length || (t.sources.reduce((sum,s) => sum+s.records,0)>4096 || t.sources.reduce((sum,s) => sum+s.records,0)<t.documents)) fail();
    for (const s of t.sources) { if (counts[s.source] === undefined) fail(); else counts[s.source] += s.records; }
  }
  if (plan.sources.some((s,i) => s.records !== counts[i])) fail();
  if (!plan.mapping) {
    if (plan.changedDocuments !== undefined || plan.targets.some(t => t.changedDocuments !== undefined)) fail();
    return;
  }
  const mapping = plan.mapping;
  const family = plan.families.find(f => f.family === mapping.targetFamily);
  if (!family || mapping.fontFamilyMap.length !== plan.sources.length || new Set(mapping.fontFamilyMap.map(c => c.source)).size !== plan.sources.length
    || mapping.fontFamilyMap.some(c => !plan.sources[c.source] || (c.style !== null && !family.styles.includes(c.style)))
    || plan.targets.some(t => t.changedDocuments === undefined || t.changedDocuments>t.documents)
    || plan.changedDocuments !== plan.targets.reduce((sum,t) => sum+(t.changedDocuments ?? 0),0)) fail();
  const mapped = mapping.fontFamilyMap.filter(c => c.style !== null).map(c => c.source).sort((a,b) => a-b);
  if (JSON.stringify(mapped) !== JSON.stringify(mapping.faces.map(f => f.source).sort((a,b) => a-b))) fail();
});

export async function readFontBatchPlan(selected: FontFamilyTarget[], family?: string, mapping?: FontBatchChoice[], inventory?: FontBatchPlan) {
  try {
    targets.parse(selected);
    if (family !== undefined && !inventory) throw new Error("Quellübersicht für die Zuordnung fehlt.");
    const params = { targets: selected, ...(family !== undefined ? { targetFamily: family, fontFamilyMap: mapping, expectedInventory: inventory } : {}) };
    const result = fontBatchPlanSchema.safeParse(await engineCall("text.fontFamilyPlan", params));
    if (!result.success) throw new Error("Sammel-Schriftplan ist unvollständig oder ungültig.");
    const returned = result.data.targets.map(({ comp, layer, prop }) => ({ comp, layer, prop }));
    if (JSON.stringify(returned) !== JSON.stringify(selected) || (family !== undefined && (result.data.mapping?.targetFamily !== family
      || JSON.stringify(result.data.mapping.fontFamilyMap) !== JSON.stringify(mapping))) || (family === undefined && result.data.mapping))
      throw new Error("Schriftplan gehört zu einer anderen Auswahl oder Zuordnung.");
    return result.data;
  } catch (cause) { throw new Error(errorMessage(cause, "Schriftplan konnte nicht gelesen werden.")); }
}
