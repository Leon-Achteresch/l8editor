import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import { errorMessage } from "@/lib/error-message";
import { textDocumentSchema } from "../../../inspector/lib/text-document";
import type { TextMatch, TextSearch } from "../types/text-replace";

export const MAX_TEXT_REPLACE_COMPS = 32;
export const MAX_TEXT_REPLACE_CHARS = 256;
const id = z.number().int().nonnegative().safe();
const target = z.object({ comp: id, layer: id, prop: id }).strict();
const style = z.object({ font: z.string(), style: z.string() }).passthrough();
export const textMatchSchema = target.extend({ start: id, end: id });
export const textSearchSchema = z.object({
  revision: id, comps: z.array(z.object({ id, name: z.string() }).strict()).min(1).max(MAX_TEXT_REPLACE_COMPS), needle: z.string().min(1),
  scannedLayers: id.max(2000), textLayers: id.max(128), total: id.max(200),
  targets: z.array(target.extend({ compName: z.string(), layerName: z.string(), before: textDocumentSchema,
    hits: z.array(z.object({ start: id, end: id, supported: z.boolean(), style: style.nullable(), reason: z.string().nullable() }).strict()).min(1).max(200),
  })).max(128),
  unsupported: z.array(z.object({ comp: id, compName: z.string(), layer: id, layerName: z.string(), reason: z.string() }).strict()).max(128),
  limits: z.object({ comps: z.literal(32), layers: z.literal(2000), textLayers: z.literal(128), documentBytes: z.literal(64000), totalBytes: z.literal(256000), matches: z.literal(200), inputChars: z.literal(256) }).strict(),
}).strict().superRefine((data,ctx) => {
  const fail = () => ctx.addIssue({ code: "custom", message: "Widersprüchliche Textsuche." });
  if (new Set(data.comps.map(c => c.id)).size !== data.comps.length || data.total !== data.targets.reduce((n,t) => n+t.hits.length,0)
    || new Set(data.targets.map(t => `${t.comp}:${t.layer}`)).size !== data.targets.length || data.textLayers>data.scannedLayers
    || data.targets.length+data.unsupported.length>data.textLayers) fail();
  for (const t of data.targets) {
    if (!data.comps.some(c => c.id===t.comp && c.name===t.compName)) fail();
    const chars = Array.from(t.before.text);
    let previous=0;
    for (const h of t.hits) {
      if (h.start<previous || h.end<=h.start || h.end>chars.length || chars.slice(h.start,h.end).join("")!==data.needle
        || (h.supported ? !h.style || h.reason!==null : h.style!==null || !h.reason)) fail();
      previous=h.end;
    }
  }
});
export const textReplacePlanSchema = z.object({
  search: textSearchSchema, selected: z.array(textMatchSchema).min(1).max(200), replacement: z.string(), changedTargets: id.max(128),
  changes: z.array(target.extend({ before: textDocumentSchema, after: textDocumentSchema, matches: id.min(1).max(200) })).min(1).max(128),
}).strict().superRefine((p,ctx) => {
  const fail = () => ctx.addIssue({ code: "custom", message: "Widersprüchlicher Ersetzungsplan." });
  if (new Set(p.selected.map(matchKey)).size!==p.selected.length || p.changedTargets!==p.changes.filter(c => JSON.stringify(c.before)!==JSON.stringify(c.after)).length
    || new Set(p.changes.map(c => `${c.comp}:${c.layer}`)).size!==p.changes.length || p.changes.reduce((n,c)=>n+c.matches,0)!==p.selected.length) fail();
  for (const change of p.changes) {
    const t=p.search.targets.find(t=>t.comp===change.comp && t.layer===change.layer && t.prop===change.prop);
    const chosen=p.selected.filter(m=>m.comp===change.comp && m.layer===change.layer && m.prop===change.prop);
    if (!t || JSON.stringify(t.before)!==JSON.stringify(change.before) || chosen.length!==change.matches
      || chosen.some(m=>!t.hits.some(h=>h.supported && h.start===m.start && h.end===m.end))) { fail(); continue; }
    const chars=Array.from(t.before.text);
    for (const m of [...chosen].sort((a,b)=>b.start-a.start)) chars.splice(m.start,m.end-m.start,...Array.from(p.replacement));
    if (chars.join("")!==change.after.text) fail();
  }
});
export function matchKey(match: TextMatch) { return JSON.stringify([match.comp,match.layer,match.prop,match.start,match.end]); }
export function validLiteral(text: string, nonempty: boolean) { return (!nonempty || text.length>0) && Array.from(text).length<=MAX_TEXT_REPLACE_CHARS && !/[\r\n\0]/u.test(text); }
export async function searchText(comps: number[], needle: string) {
  try {
    const checked=textSearchSchema.safeParse(await engineCall("text.searchContent",{comps,needle}));
    if(!checked.success)throw new Error("Suchantwort ist unvollständig oder ungültig.");
    const result=checked.data;
    if (JSON.stringify(result.comps.map(c=>c.id))!==JSON.stringify(comps) || result.needle!==needle) throw new Error("Suchantwort gehört zu einer anderen Auswahl.");
    return result;
  } catch (cause) { throw new Error(errorMessage(cause,"Textsuche fehlgeschlagen.")); }
}
export async function previewText(search: TextSearch, selected: TextMatch[], replacement: string) {
  try {
    const checked=textReplacePlanSchema.safeParse(await engineCall("text.replacePlan",{comps:search.comps.map(c=>c.id),needle:search.needle,selected,replacement,expectedSearch:search}));
    if(!checked.success)throw new Error("Ersetzungsplan ist unvollständig oder ungültig.");
    const result=checked.data;
    if (JSON.stringify(result.search)!==JSON.stringify(search) || JSON.stringify(result.selected)!==JSON.stringify(selected) || result.replacement!==replacement) throw new Error("Ersetzungsplan gehört zu einer anderen Auswahl.");
    return result;
  } catch (cause) { throw new Error(errorMessage(cause,"Ersetzungsplan konnte nicht gelesen werden.")); }
}
