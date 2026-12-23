import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import type { AddonTarget } from "../types/addon-catalog";

const columnSchema = z.object({
  id: z.string(),
  kind: z.enum(["text", "longText", "choice", "color", "number", "toggle", "font", "media", "mediaList", "point", "list"]),
  label: z.string(),
  default: z.unknown().optional(),
  required: z.boolean().default(false),
  more: z.boolean().default(false),
  newOnly: z.boolean().default(false),
  choices: z.array(z.tuple([z.string(), z.string()])).default([]),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().optional(),
  hint: z.string().optional(),
  minItems: z.number().int().optional(),
  maxItems: z.number().int().optional(),
  itemLabel: z.string().optional(),
  source: z.string().optional(),
  of: z.string().optional(),
  when: z.record(z.string(), z.array(z.unknown())).optional(),
});
export const addonFieldSchema = columnSchema.extend({ columns: z.array(columnSchema).default([]) });
export const addonSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  keywords: z.array(z.string()),
  span: z.enum(["own", "whole", "cues", "end"]),
  fields: z.array(addonFieldSchema),
});
export const addonStateSchema = z.object({
  id: z.string(),
  values: z.record(z.string(), z.unknown()),
  comp: z.number().nullable(),
  placed: z.boolean(),
  edited: z.boolean(),
});

function readable<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error("Die Add-ons ließen sich nicht lesen. Starte die App neu.");
  return result.data;
}

export const addonsQueryOptions = queryOptions({
  queryKey: ["engine", "addons"],
  queryFn: async () => readable(z.array(addonSchema), await engineCall("addon.list", { fields: true })),
  staleTime: Infinity,
  retry: false,
});

export async function readAddon({ id, layer, comp }: AddonTarget) {
  return readable(addonStateSchema, await engineCall("addon.read", isNewAddon({ id, layer, comp }) ? { id } : addonPlace({ id, layer, comp })));
}

export function isNewAddon({ layer, comp }: AddonTarget) {
  return layer === undefined && comp === undefined;
}

export function addonPlace({ layer, comp }: AddonTarget) {
  return { ...(comp !== undefined && { comp }), ...(layer !== undefined && { layer }) };
}
