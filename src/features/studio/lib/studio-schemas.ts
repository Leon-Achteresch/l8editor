import { z } from "zod";
import { messageSchema, transcriptSchema, turnEventSchema, turnSchema } from "@/features/ai-chat/lib/chat-schemas";

export const mediaSchema = z.object({
  item: z.number(), name: z.string(), kind: z.enum(["video", "image", "audio", "other"]),
  seconds: z.number().nullable(), width: z.number().nullable(), height: z.number().nullable(), audio: z.boolean(), hint: z.string().optional(),
});

export const noteSchema = z.object({
  id: z.string(), comp: z.number(), from: z.number(), to: z.number().nullable(),
  x: z.number().nullable(), y: z.number().nullable(), text: z.string(), hint: z.string().optional(),
});

export const fontSchema = z.object({ family: z.string(), weights: z.array(z.number()).default([]), italic: z.boolean().default(false) });

export const contextSchema = z.object({
  media: z.array(mediaSchema),
  notes: z.array(noteSchema),
  styles: z.array(z.object({ id: z.string(), name: z.string(), instructions: z.string() })),
  layers: z.array(z.object({ comp: z.number(), layer: z.number(), name: z.string(), hint: z.string().optional() })),
  skills: z.array(z.object({ name: z.string(), description: z.string() })).default([]),
  fonts: z.array(fontSchema).default([]),
});

export const imageSchema = z.object({ type: z.literal("image"), media_type: z.string(), data: z.string() });

export const referenceSchema = z.object({ text: z.string(), image: imageSchema.nullable() });

export const threadMetaSchema = z.object({
  id: z.string(), project: z.string().nullable(), title: z.string(),
  createdAt: z.number(), updatedAt: z.number(), archived: z.boolean(), unread: z.boolean(),
  pinned: z.boolean().default(false), order: z.number().nullable().default(null), parent: z.object({ thread: z.string(), call: z.string() }).nullable().default(null),
});

const providerSchema = z.object({
  profile: z.enum(["codex", "claude", "anthropic", "ollama", "lmstudio", "custom"]), model: z.string(), local: z.boolean(), address: z.string().nullable(),
  recipient: z.object({ key: z.string(), name: z.string() }).nullable(),
});

const queuedMessageSchema = z.object({
  id: z.string(), kind: z.enum(["message", "answer", "continue"]).default("message"), state: z.enum(["planned", "running", "stopped", "failed"]).default("planned"),
  queuedAt: z.number().default(0), call: z.string().nullable().default(null), reference: referenceSchema.nullable().default(null), text: z.string(), context: contextSchema, images: z.array(imageSchema), files: z.array(z.string()), plan: z.boolean(), provider: providerSchema.nullable().catch(null),
});

export const checkedMediaSchema = z.object({ path: z.string(), problem: z.enum(["missing", "empty", "damaged", "unsupported", "locked"]).nullable() });

export const versionSchema = z.object({ id: z.string(), number: z.number(), createdAt: z.number(), end: z.number(), image: z.string().nullable() });

export const studioTurnSchema = turnSchema.extend({ background: z.object({ asked: messageSchema, version: versionSchema.nullable(), problem: z.string().nullable() }).nullish() });

const answerSchema = z.object({ end: z.number(), startedAt: z.number(), workedUntil: z.number().nullable(), finishedAt: z.number(), recipient: z.string().nullable().optional(), from: z.number().optional() });

export const studioEventSchema = z.union([turnEventSchema, z.object({ type: z.literal("progress"), text: z.string(), share: z.number() })]);

export const childEventSchema = z.object({
  parent: z.string(), call: z.string(), child: z.string(), title: z.string(),
  event: z.union([studioEventSchema, z.object({ type: z.literal("started"), asked: messageSchema }), z.object({ type: z.literal("ended"), state: z.enum(["done", "failed", "stopped"]), error: z.string().nullish().transform((error) => error ?? null) })]),
});

export const backgroundEventSchema = z.object({ thread: z.string(), state: z.enum(["opening", "running", "saving", "done", "failed"]) });

export const capacitySchema = z.object({ running: z.number(), most: z.number(), freeMemoryGb: z.number().nullable(), mayStart: z.boolean() });

export const foundSchema = z.object({ thread: z.string(), position: z.number().nullable(), excerpt: z.string() });

export const threadSchema = threadMetaSchema.extend({
  transcript: transcriptSchema,
  queue: z.array(queuedMessageSchema),
  versions: z.array(versionSchema),
  answers: z.array(answerSchema).default([]),
});

export const projectsSchema = z.array(z.object({
  path: z.string().nullable(), name: z.string(), updatedAt: z.number(), exists: z.boolean(), threads: z.array(threadMetaSchema),
}));

export const styleSchema = z.object({
  id: z.string(), name: z.string(), description: z.string(), instructions: z.string(), builtin: z.boolean(), image: z.string().nullable(),
});
