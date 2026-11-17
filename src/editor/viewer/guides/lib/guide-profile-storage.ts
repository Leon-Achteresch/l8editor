import { GUIDE_STORAGE_LIMIT, guideLibrarySchema } from "./guide-profiles";
import type { GuideProfile, StoredGuideProfiles } from "../types/guide-profiles";

export const GUIDE_PROFILES_KEY = "l8editor:guide-profiles";
export function readGuideProfiles(): StoredGuideProfiles {
  try {
    const raw = localStorage.getItem(GUIDE_PROFILES_KEY);
    if (raw === null) return { profiles: [], problem: null };
    if (raw.length > GUIDE_STORAGE_LIMIT) throw new Error("limit");
    const result = guideLibrarySchema.safeParse(JSON.parse(raw));
    return result.success ? { profiles: result.data.profiles, problem: null }
      : { profiles: [], problem: "Schutzbereichsprofile sind beschädigt oder veraltet. Daten bleiben erhalten." };
  } catch { return { profiles: [], problem: "Schutzbereichsprofile konnten nicht gelesen werden. Daten bleiben erhalten." }; }
}
export function writeGuideProfiles(profiles: GuideProfile[]) {
  const raw = JSON.stringify(guideLibrarySchema.parse({ version: 1, profiles }));
  if (raw.length > GUIDE_STORAGE_LIMIT) throw new Error("Schutzbereichsprofile sind zu groß.");
  localStorage.setItem(GUIDE_PROFILES_KEY, raw);
}
