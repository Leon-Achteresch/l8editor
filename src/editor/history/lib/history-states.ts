import { z } from "zod";
import type { HistoryLists } from "../types/history";

const historySchema = z.object({
  states: z.array(z.object({ id: z.string(), label: z.string(), current: z.boolean(), line: z.boolean() })),
});

export function readHistory(value: unknown): HistoryLists {
  const { states } = historySchema.parse(value);
  return {
    steps: states.filter((state) => state.line).reverse(),
    others: states.filter((state) => !state.line).reverse(),
  };
}
