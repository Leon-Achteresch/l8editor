import { z } from "zod";

const toolResultSchema = z.object({ type: z.literal("tool_result"), tool_use_id: z.string(), content: z.string(), is_error: z.boolean().optional(), image: z.string().optional() });

const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("image"), media_type: z.string(), data: z.string() }),
  z.object({ type: z.literal("tool_use"), id: z.string(), name: z.string(), input: z.unknown() }),
  toolResultSchema,
]);

export const messageSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.array(blockSchema) });

const historySchema = z.object({ messages: z.array(messageSchema), pendingResults: z.array(toolResultSchema) });

export const transcriptSchema = historySchema.extend({ local: z.boolean() });

export const turnSchema = historySchema.extend({ undoable: z.boolean(), projectEpoch: z.number().nullable(), error: z.string().nullable() });

export const turnEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("message"), message: messageSchema }),
  z.object({ type: z.literal("result"), result: toolResultSchema }),
]);
