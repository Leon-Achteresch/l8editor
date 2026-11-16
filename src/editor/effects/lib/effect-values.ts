import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";

const id = z.number().int().nonnegative();
export const effectPresetContextSchema = z.object({ revision: id, comp: id, layer: id, effect: id.nullable(), name: z.string().nullable() });
export const savedEffectValuesSchema = z.object({ path: z.string().min(1), name: z.string().min(1), registered: z.boolean(), warning: z.string().min(1).nullable() }).refine((value) => value.registered || value.warning !== null);
export const effectValuesQueryOptions = queryOptions({
  queryKey: ["engine", "effectValues"],
  queryFn: async () => z.array(z.object({ path: z.string().min(1), name: z.string(), error: z.string().optional() })).parse(await engineCall("anim.effectPresets")),
  staleTime: 0,
  retry: false,
  refetchOnWindowFocus: false,
});

export function effectValuesFileName(name: string): string {
  const safe = name.trim().replace(/[\x00-\x1f\x7f/\\:]/g, "_").slice(0, 96).trim();
  return `${safe || "Effektstartwerte"}.ecpreset`;
}
