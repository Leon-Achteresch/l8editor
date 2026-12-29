import { z } from "zod";
import { engineCall } from "../../../lib/engine";
import { guideLineSchema } from "./guide-lines";
import type { GuideProfile, GuideTarget } from "../types/guide-profiles";

export const GUIDE_PROFILE_LIMIT = 20;
export const GUIDE_STORAGE_LIMIT = 256_000;
export const guideLabelSchema = z.string().trim().min(1).max(48).refine(value => !/\p{Cc}/u.test(value));
export const guideDocumentSchema = z.object({
  l8engineGuides: z.literal(1), width: z.number().int().min(1).max(30_000), height: z.number().int().min(1).max(30_000),
  guides: z.array(guideLineSchema).max(128),
}).strict().refine(doc => doc.guides.every(guide => guide.position >= 0 && guide.position <= (guide.percent ? 100 : guide.vertical ? doc.width : doc.height)));
export const guideProfileSchema = z.object({
  version: z.literal(1), name: guideLabelSchema,
  platform: z.string().trim().min(1).max(64).refine(value => !/\p{Cc}/u.test(value)),
  usage: z.enum(["normal", "ad"]), reviewedOn: z.iso.date().refine(value => !value.startsWith("0000")),
  document: guideDocumentSchema.refine(doc => doc.guides.length > 0),
}).strict();
export const guideLibrarySchema = z.object({ version: z.literal(1), profiles: z.array(guideProfileSchema).max(GUIDE_PROFILE_LIMIT) }).strict()
  .refine(library => new Set(library.profiles.map(profile => profile.name.toLowerCase())).size === library.profiles.length);
const inspectionSchema = z.object({ comp: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), document: guideDocumentSchema }).strict();

export async function inspectGuideProfile(target: GuideTarget, profile?: GuideProfile) {
  try {
    const raw = await engineCall("view.guideProfile", { comp: target.id, ...(profile ? { profile } : {}) });
    const result = inspectionSchema.safeParse(raw);
    if (!result.success) throw new Error("Hilfslinien-Antwort ist unvollständig oder ungültig.");
    const data = result.data;
    if (data.comp !== target.id || data.document.width !== target.width || data.document.height !== target.height
      || (profile && JSON.stringify(data.document) !== JSON.stringify(guideDocumentSchema.parse(profile.document)))) {
      throw new Error("Hilfslinienprofil oder Ziel ist nicht mehr aktuell.");
    }
    return data;
  } catch (cause) {
    throw cause instanceof Error ? cause : new Error(typeof cause === "string" && cause.trim() ? cause : "Hilfslinien konnten nicht geprüft werden.");
  }
}
