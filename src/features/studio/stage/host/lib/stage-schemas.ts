import { z } from "zod";

const triple = z.tuple([z.number(), z.number(), z.number()]);
const quadruple = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const index = z.number().int().nonnegative();
const size = z.number().int().positive();

const mediaSchema = z.object({ name: z.string(), url: z.string(), kind: z.enum(["image", "svg", "video", "model"]), width: z.number(), height: z.number(), duration: z.number() });
const cameraSchema = z.object({
  fov: z.array(z.number()), position: z.array(triple), quaternion: z.array(quadruple),
  ground: z.object({ origin: triple, normal: triple }).nullable(),
});
const objectSchema = z.object({
  name: z.string(), kind: z.string(), box: quadruple, world: triple, size: triple, distance: z.number(), visible: z.number(), text: z.string().optional(),
});

export const stageJobSchema = z.object({
  id: z.string(), kind: z.enum(["preview", "render"]), code: z.string(), width: size, height: size, fps: z.number().positive(), duration: z.number().positive(),
  transparent: z.boolean(), samples: z.number(), indexes: z.array(index).nullable(), media: z.array(mediaSchema),
  fonts: z.array(z.object({ family: z.string(), weight: z.number(), url: z.string() })), camera: cameraSchema.nullable().default(null),
});

export const stageReplySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), frames: size, hasSound: z.boolean() }),
  z.object({ type: z.literal("frame"), index, width: size, height: size, pixels: z.instanceof(ArrayBuffer) }),
  z.object({ type: z.literal("layout"), index, objects: z.array(objectSchema) }),
  z.object({ type: z.literal("sound"), samples: z.instanceof(Float32Array).nullable() }),
  z.object({ type: z.literal("failed"), message: z.string(), line: z.number().optional() }),
  z.object({ type: z.literal("log"), line: z.string() }),
]);
