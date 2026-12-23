import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";

const fontsSchema = z.object({ families: z.array(z.object({ family: z.string() })) });

export const fontsQueryOptions = queryOptions({
  queryKey: ["engine", "fonts"],
  queryFn: async () => fontsSchema.parse(await engineCall("text.fonts")).families.map((font) => font.family),
  staleTime: 60_000,
  retry: false,
});
