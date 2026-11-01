import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";

const builtinPresetsSchema = z.array(z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string().nullish(),
}));

export const builtinPresetsQueryOptions = queryOptions({
  queryKey: ["engine", "builtinPresets"],
  queryFn: async () => builtinPresetsSchema.parse(await engineCall("anim.builtinPresets")),
  staleTime: Infinity,
  retry: false,
});
