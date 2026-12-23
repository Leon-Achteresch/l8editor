import { z } from "zod";

const id = z.number().int().nonnegative();
const finite = z.number().finite();

export const participantSchema = z.object({
  id, name: z.string(), color: z.number().int().min(0).max(7), role: z.enum(["edit", "watch"]), connected: z.boolean(), left: z.boolean(),
});

export const statusSchema = z.object({
  role: z.enum(["host", "guest"]).nullable(),
  phase: z.enum(["active", "reconnecting", "ended"]).nullable(),
  ended: z.enum(["stopped", "projectSwitched", "removed", "full", "otherVersion", "left", "moved", "lost"]).nullable(),
  you: id,
  mayEdit: z.boolean(),
  participants: z.array(participantSchema),
  project: z.string().nullable(),
  code: z.string().nullable(),
  codeSeconds: z.number().nullable(),
  address: z.string().nullable(),
  media: z.number().min(0).max(1).nullable(),
  mediaProblem: z.string().nullable(),
  backup: z.object({ path: z.string(), project: z.string().nullable() }).nullable(),
});

export const networkSchema = z.object({ name: z.string(), address: z.string() });

export const presenceSchema = z.object({
  comp: id.nullable(),
  time: finite,
  layers: z.array(id),
  pointer: z.discriminatedUnion("area", [
    z.object({ area: z.literal("viewer"), x: finite, y: finite }),
    z.object({ area: z.literal("timeline"), time: finite, layer: id.nullable() }),
  ]).nullable(),
});

export const seenSchema = z.array(z.object({ id, presence: presenceSchema.nullable() }));
