import { useEffect, useState } from "react";
import { loadProfiles } from "../lib/ai-profiles";
import type { AiProfile, AiProfileId } from "../types/ai-profile";

const STORAGE_KEY = "l8editor:ai-profile";
const DEFAULT_PROFILE: AiProfileId = "anthropic";

function storedProfile(): AiProfileId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "ollama" || stored === "lmstudio" || stored === "custom" ? stored : DEFAULT_PROFILE;
  } catch { return DEFAULT_PROFILE; }
}

export function useAiProfile() {
  const [profiles, setProfiles] = useState<AiProfile[]>([]);
  const [profile, setProfile] = useState<AiProfileId>(storedProfile);

  useEffect(() => {
    let active = true;
    loadProfiles().then(
      (loaded) => { if (active) setProfiles(loaded); },
      () => { if (active) setProfiles([]); },
    );
    return () => { active = false; };
  }, []);

  function choose(next: AiProfileId) {
    setProfile(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { return; }
  }

  const current = profiles.find((entry) => entry.id === profile) ?? null;
  return { profiles, profile, current, choose, replaceProfiles: setProfiles };
}
