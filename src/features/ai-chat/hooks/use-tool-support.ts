import { useEffect, useState } from "react";
import { isCliProfile, loadToolSupport } from "../lib/ai-profiles";
import type { AiProfile } from "../types/ai-profile";
import type { CheckedModel, Recheck } from "../types/tool-support";

export function useToolSupport(profile: AiProfile | null, model: string | null) {
  const [checked, setChecked] = useState<CheckedModel | null>(null);
  const [recheck, setRecheck] = useState<Recheck | null>(null);
  const id = profile?.id ?? null;
  const target = `${id}:${profile?.baseUrl ?? ""}:${model ?? ""}`;
  const attempt = recheck?.target === target ? recheck.attempt : 0;
  const request = `${target}:${attempt}`;

  useEffect(() => {
    if (!id || !model || id === "anthropic" || isCliProfile(id)) return;
    let active = true;
    loadToolSupport(id, model, attempt > 0).then(
      (support) => { if (active) setChecked({ request, support }); },
      () => { if (active) setChecked({ request, support: null }); },
    );
    return () => { active = false; };
  }, [id, model, attempt, request]);

  const support = checked?.request === request ? checked.support : null;
  return {
    missing: support === "text" || support === "rejected",
    recheck: () => setRecheck({ target, attempt: attempt + 1 }),
  };
}
