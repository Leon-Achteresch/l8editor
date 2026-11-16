import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useGroupRef } from "react-resizable-panels";
import { useStackedLayout } from "./use-stacked-layout";
import { editorLayoutStorage } from "../lib/editor-layout-storage";
import { LAYOUT_PROFILES_KEY, readLayoutProfiles, writeLayoutProfiles } from "../lib/layout-profile-storage";
import { LAYOUT_GROUP_IDS, LAYOUT_PROFILE_LIMIT, layoutProfileNameSchema, layoutProfileSizesSchema } from "../lib/layout-profiles";
import type { LayoutProfile, LayoutProfilesController } from "../types/layout-profiles";

export function useLayoutProfiles(enabled: boolean): LayoutProfilesController {
  const groups = { columns: useGroupRef(), rows: useGroupRef(), stage: useGroupRef() };
  const stacked = useStackedLayout();
  const [stored, setStored] = useState(readLayoutProfiles);
  const [error, setError] = useState<string | null>(null);
  const available = enabled && !stacked;
  useEffect(() => {
    const reload = (event: StorageEvent) => {
      if (event.key === LAYOUT_PROFILES_KEY || event.key === null) { setStored(readLayoutProfiles()); setError(null); }
    };
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  const currentSizes = () => layoutProfileSizesSchema.parse({
    columns: groups.columns.current?.getLayout(), rows: groups.rows.current?.getLayout(), stage: groups.stage.current?.getLayout(),
  });
  const persist = (profiles: LayoutProfile[]) => {
    try { writeLayoutProfiles(profiles); setStored({ profiles, problem: null }); setError(null); return true; }
    catch { setError("Größenprofile konnten nicht gespeichert werden. Der bisherige Stand bleibt erhalten."); return false; }
  };
  const saveProfile = (input: string) => {
    if (!available || stored.problem) return false;
    const name = layoutProfileNameSchema.safeParse(input);
    if (!name.success) { setError("Bitte einen Namen mit 1–48 Zeichen eingeben."); return false; }
    if (stored.profiles.some((profile) => profile.name.toLowerCase() === name.data.toLowerCase())) {
      setError("Dieser Profilname ist bereits vergeben."); return false;
    }
    if (stored.profiles.length >= LAYOUT_PROFILE_LIMIT) { setError("Maximal 20 Größenprofile möglich."); return false; }
    try { return persist([...stored.profiles, { name: name.data, sizes: currentSizes() }]); }
    catch { setError("Panelgrößen sind noch nicht verfügbar."); return false; }
  };
  const applyProfile = (name: string) => {
    if (!available || stored.problem) return false;
    const profile = stored.profiles.find((profile) => profile.name === name);
    if (!profile) { setError("Das Größenprofil ist nicht mehr verfügbar."); return false; }
    try {
      currentSizes();
      // Commit outer dimensions before measuring the nested stage's pixel bounds.
      for (const group of ["columns", "rows", "stage"] as const) {
        flushSync(() => groups[group].current?.setLayout(profile.sizes[group]));
      }
      const applied = currentSizes();
      for (const group of ["columns", "rows", "stage"] as const) {
        editorLayoutStorage.setItem(`react-resizable-panels:${LAYOUT_GROUP_IDS[group]}`, JSON.stringify(applied[group]));
      }
      setError(null); return true;
    } catch { setError("Größenprofil konnte nicht angewendet werden."); return false; }
  };
  const deleteProfile = (name: string) => {
    if (stored.problem) return false;
    return persist(stored.profiles.filter((profile) => profile.name !== name));
  };
  return { ...stored, groups, available, error, saveProfile, applyProfile, deleteProfile, resetProfiles: () => persist([]) };
}
