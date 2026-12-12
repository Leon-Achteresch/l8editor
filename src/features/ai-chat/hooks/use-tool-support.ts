import { useEffect, useState } from "react";
import { loadToolSupport } from "../lib/ai-profiles";
import type { AiProfile } from "../types/ai-profile";
import type { CheckedModel } from "../types/tool-support";

export function useToolSupport(profile: AiProfile | null, model: string | null) {
  const [checked, setChecked] = useState<CheckedModel | null>(null);
  const id = profile?.id ?? null;
  const request = `${id}:${profile?.baseUrl ?? ""}:${model ?? ""}`;

  useEffect(() => {
    if (!id || !model || id === "anthropic") return;
    let active = true;
    loadToolSupport(id, model).then(
      (support) => { if (active) setChecked({ request, support }); },
      () => { if (active) setChecked({ request, support: null }); },
    );
    return () => { active = false; };
  }, [id, model, request]);

  const support = checked?.request === request ? checked.support : null;
  return { missing: support === "text" || support === "rejected" };
}
