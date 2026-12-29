import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { isCliProfile, loadCliStatus } from "../lib/ai-profiles";
import type { AiCliStatus } from "../types/ai-cli-status";
import type { AiProfileId } from "../types/ai-profile";

export function useCliStatus(profile: AiProfileId | null) {
  const [checked, setChecked] = useState<(AiCliStatus & { request: string }) | null>(null);
  const [attempt, setAttempt] = useState(0);
  const request = `${profile}:${attempt}`;

  useEffect(() => {
    if (!profile || !isCliProfile(profile)) return;
    let active = true;
    loadCliStatus(profile).then(
      (status) => { if (active) setChecked({ ...status, request }); },
      (reason: unknown) => { if (active) setChecked({ ready: false, hint: errorMessage(reason, "Die Prüfung ist fehlgeschlagen."), command: null, request }); },
    );
    return () => { active = false; };
  }, [profile, request]);

  const checking = isCliProfile(profile) && checked?.request !== request;
  const known = checked?.request.startsWith(`${profile}:`) ? checked : null;
  return {
    checking,
    ready: !checking && known?.ready === true,
    hint: known?.hint ?? null,
    command: known?.command ?? null,
    recheck: () => setAttempt((value) => value + 1),
  };
}
