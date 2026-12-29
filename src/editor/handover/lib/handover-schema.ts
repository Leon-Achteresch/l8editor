import { z } from "zod";

const LATEST_SECONDS = 8.64e12;
const bytes = z.number().nonnegative();
const createdAt = z.number().nonnegative().max(LATEST_SECONDS).catch(0);

export const handoverNoteSchema = z.object({ from: z.string(), status: z.string(), open: z.string(), contact: z.string() });
export const handoverFontSchema = z.object({ family: z.string(), reason: z.enum(["missing", "license"]) });
const contents = {
  name: z.string(), files: z.number().int().nonnegative(), bytes,
  missing: z.array(z.string()), fonts: z.array(handoverFontSchema),
};
export const handoverOverviewSchema = z.object({ ...contents, unused: z.number().int().nonnegative(), personal: z.boolean() });
export const handoverPackageSchema = z.object({ ...contents, createdAt, note: handoverNoteSchema, newer: z.boolean() });
export const handedNoteSchema = z.object({ createdAt, note: handoverNoteSchema }).nullable();
export const handoverStepSchema = z.object({ done: bytes, total: bytes });
export const packedBytesSchema = bytes.nullable();
export const acceptedPathSchema = z.string().min(1).nullable();
export const openedFilesSchema = z.array(z.string().min(1));
