import { useEffect, useState } from "react";
import { loadProfiles } from "../lib/ai-profiles";
import { findDefaultProfile } from "../lib/default-profile";
import type { AiProfile, AiProfileId } from "../types/ai-profile";

const STORAGE_KEY = "l8editor:ai-profile";
const PROFILE_IDS: readonly AiProfileId[] = ["codex", "claude", "anthropic", "ollama", "lmstudio", "custom"];
const FALLBACK_PROFILE: AiProfileId = "codex";

function storedProfile(): AiProfileId | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return PROFILE_IDS.find((id) => id === stored) ?? null;
  } catch { return null; }
}

export function useAiProfile() {
  const [profiles, setProfiles] = useState<AiProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<AiProfileId | null>(storedProfile);

  useEffect(() => {
    let active = true;
    const settle = (found: AiProfileId) => { if (active) setProfile((chosen) => chosen ?? found); };
    const finish = () => { if (active) setLoading(false); };
    loadProfiles().then(
      async (loaded) => {
        if (!active) return;
        setProfiles(loaded);
        if (!storedProfile()) settle(await findDefaultProfile(loaded));
      },
      (reason: unknown) => {
        console.error("Die KI-Anbieter konnten nicht geladen werden.", reason);
        settle(FALLBACK_PROFILE);
      },
    ).finally(finish);
    return () => { active = false; };
  }, []);

  function choose(next: AiProfileId) {
    setProfile(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { return; }
  }

  const current = profiles.find((entry) => entry.id === profile) ?? null;
  return { profiles, profile, loading, current, choose, replaceProfiles: setProfiles };
}
