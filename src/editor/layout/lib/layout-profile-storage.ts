import { layoutProfilesSchema } from "./layout-profiles";
import type { LayoutProfile, StoredLayoutProfiles } from "../types/layout-profiles";

// Named profiles stay local; the existing current-layout settings keep their sync behavior.
export const LAYOUT_PROFILES_KEY = "l8editor:layout-profiles";

export function readLayoutProfiles(): StoredLayoutProfiles {
  try {
    const raw = localStorage.getItem(LAYOUT_PROFILES_KEY);
    if (raw === null) return { profiles: [], problem: null };
    const result = layoutProfilesSchema.safeParse(JSON.parse(raw));
    if (result.success) return { profiles: result.data.profiles, problem: null };
    return { profiles: [], problem: "Gespeicherte Größenprofile sind ungültig oder stammen aus einer anderen Version." };
  } catch {
    return { profiles: [], problem: "Größenprofile konnten nicht gelesen werden." };
  }
}

export function writeLayoutProfiles(profiles: LayoutProfile[]) {
  const data = layoutProfilesSchema.parse({ version: 1, profiles });
  localStorage.setItem(LAYOUT_PROFILES_KEY, JSON.stringify(data));
}
