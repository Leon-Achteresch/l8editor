import { z } from "zod";
import { queryOptions } from "@tanstack/react-query";
import { engineCall } from "../../lib/engine";

const effectsSchema = z.array(z.object({ id: z.string(), name: z.string(), category: z.string() }));
export const effectsQueryOptions = queryOptions({
  queryKey: ["engine", "effects"],
  queryFn: async () => effectsSchema.parse(await engineCall("effect.list")),
  staleTime: Infinity,
  retry: false,
});
