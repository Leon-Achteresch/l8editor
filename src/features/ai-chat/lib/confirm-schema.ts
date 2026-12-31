import { z } from "zod";

export const CONFIRM_EVENT = "ai:confirm";
export const confirmRequestSchema = z.object({ id: z.string(), tool: z.string(), args: z.unknown(), expires_in_ms: z.number(), origin: z.literal("mcp").optional(), thread: z.string().nullish() });
