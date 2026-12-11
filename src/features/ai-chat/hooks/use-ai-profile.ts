import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { loadModels, loadProfiles } from "../lib/ai-profiles";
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
  const [models, setModels] = useState<{ profile: AiProfileId; model: string | null; error: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    loadProfiles().then(
      (loaded) => { if (active) setProfiles(loaded); },
      () => { if (active) setProfiles([]); },
    );
    return () => { active = false; };
  }, []);

  const current = profiles.find((entry) => entry.id === profile);
  const defaultModel = current?.defaultModel ?? null;
  useEffect(() => {
    if (!current || defaultModel) return;
    let active = true;
    loadModels(profile).then(
      (listed) => { if (active) setModels({ profile, model: listed[0] ?? null, error: listed.length ? null : `${current.label} hat kein Modell geladen.` }); },
      (cause: unknown) => { if (active) setModels({ profile, model: null, error: errorMessage(cause, `${current.label} ist nicht erreichbar.`) }); },
    );
    return () => { active = false; };
  }, [current, defaultModel, profile]);

  const listed = models?.profile === profile ? models : null;
  const model = defaultModel ?? listed?.model ?? null;

  function choose(next: AiProfileId) {
    setProfile(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { return; }
  }

  return { profiles, profile, model, modelError: defaultModel ? null : listed?.error ?? null, choose };
}
