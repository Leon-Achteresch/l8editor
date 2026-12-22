import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GUIDE_PROFILE_LIMIT, guideProfileSchema, inspectGuideProfile } from "../lib/guide-profiles";
import { GUIDE_PROFILES_KEY, readGuideProfiles, writeGuideProfiles } from "../lib/guide-profile-storage";
import type { GuideProfilesProps } from "../types/guide-profiles";

export function useGuideProfiles({ target, generation, revision, busy, execute }: GuideProfilesProps) {
  const scope = useId();
  const [stored, setStored] = useState(readGuideProfiles);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState("");
  const [usage, setUsage] = useState<"normal" | "ad">("normal");
  const [reviewedOn, setReviewedOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const profile = stored.profiles.find(item => item.name === selected);
  const available = !busy && !pending && !stored.problem && (!selected || Boolean(profile));
  useEffect(() => {
    const reload = (event: StorageEvent) => { if (event.key === GUIDE_PROFILES_KEY || event.key === null) setStored(readGuideProfiles()); };
    window.addEventListener("storage", reload); return () => window.removeEventListener("storage", reload);
  }, []);
  const inspection = useQuery({ queryKey: ["guide-profile", scope, generation, revision, target, profile],
    queryFn: () => inspectGuideProfile(target, profile), enabled: available, retry: false, gcTime: 0, refetchOnWindowFocus: false, placeholderData: undefined });
  const data = available && !inspection.isFetching ? inspection.data : undefined;
  return { stored, selected, profile, name, setName, platform, setPlatform, usage, setUsage, reviewedOn, setReviewedOn, inspection, data, message,
    pending, error: error || (selected && !profile ? "Dieses Profil ist nicht mehr vorhanden. Neu auswählen." : null),
    select: (value: string) => { setSelected(value); setError(null); setMessage(null); },
    save: () => {
      if (!data || selected) return;
      const parsed = guideProfileSchema.safeParse({ version: 1, name, platform, usage, reviewedOn, document: data.document });
      if (!parsed.success) { setError("Name, Plattform und gültiges Prüfdatum angeben. Mindestens eine Hilfslinie im Format ist erforderlich."); return; }
      const current = readGuideProfiles();
      if (current.problem) { setStored(current); return; }
      if (current.profiles.some(item => item.name.toLowerCase() === parsed.data.name.toLowerCase())) { setError("Dieser Profilname ist bereits vergeben."); return; }
      if (current.profiles.length >= GUIDE_PROFILE_LIMIT) { setError("Maximal 20 Schutzbereichsprofile möglich."); return; }
      try {
        const profiles = [...current.profiles, parsed.data];
        writeGuideProfiles(profiles); setStored({ profiles, problem: null }); setSelected(parsed.data.name); setError(null); setMessage("Profil lokal gespeichert.");
      } catch { setError("Profil konnte nicht gespeichert werden. Bisherige Daten bleiben erhalten."); }
    },
    apply: async () => {
      if (!data || !profile) return;
      // Re-read before a mutation: another window may have removed/replaced the selection.
      const current = readGuideProfiles();
      if (current.problem || JSON.stringify(current.profiles.find(item => item.name === selected)) !== JSON.stringify(profile)) {
        setStored(current); setError("Profil wurde geändert. Neu auswählen und prüfen."); return;
      }
      setPending(true); setError(null); setMessage(null);
      try {
        const success = await execute("view.applyGuideProfile", { comp: target.id, profile, expectedRevision: data.revision, confirmAppend: true });
        if (success) setMessage("Hilfslinien ergänzt. Rückgängig über Undo.");
        else setError("Hilfslinien wurden nicht übernommen. Ziel erneut prüfen und bewusst bestätigen.");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Hilfslinien konnten nicht übernommen werden.");
      } finally { setPending(false); }
    },
  };
}
