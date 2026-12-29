import { z } from "zod";
import { queryOptions } from "@tanstack/react-query";
import { engineCall } from "../../lib/engine";

const keywordsSchema = z.record(z.string(), z.string());
const effectsSchema = z.array(z.object({ id: z.string(), name: z.string(), category: z.string() }));
export const effectsQueryOptions = queryOptions({
  queryKey: ["engine", "effects"],
  queryFn: async () => {
    const [effects, { default: file }] = await Promise.all([engineCall("effect.list"), import("./effect-keywords.json")]);
    const keywords = keywordsSchema.parse(file);
    return effectsSchema.parse(effects).map((effect) => ({ ...effect, keywords: keywords[effect.id] }));
  },
  staleTime: Infinity,
  retry: false,
});
