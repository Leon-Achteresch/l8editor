import { z } from "zod";
import type { ColorPicture, ColorState } from "../types/color";

const stateSchema = z.object({
  present: z.boolean(), enabled: z.boolean(), values: z.record(z.string(), z.number()), animated: z.array(z.string()), lut: z.string().nullable(),
});
const pictureSchema = z.object({ width: z.number().positive(), height: z.number().positive(), src: z.string().startsWith("data:image/png;base64,") });
const compareSchema = z.object({ before: pictureSchema, after: pictureSchema });

export const readColorState = (value: unknown): ColorState => stateSchema.parse(value);
export const readComparison = (value: unknown): { before: ColorPicture; after: ColorPicture } => compareSchema.parse(value);
export const lutName = (path: string) => path.split(/[\\/]/).at(-1)?.replace(/\.cube$/i, "") ?? path;
