import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { z } from "zod";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { ConsentTopic } from "../types/controls";

const consentsSchema = z.object({ googleFonts: z.boolean().default(false), githubSkills: z.boolean().default(false) });
const TOPICS = {
  fonts: { read: "studio_font_consent", write: "studio_font_consent_set", key: "googleFonts" },
  skills: { read: "studio_skill_consent", write: "studio_skill_consent_set", key: "githubSkills" },
} as const;

export function useConsent(topic: ConsentTopic) {
  const { read, write, key } = TOPICS[topic];
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isTauri()) return;
    let shown = true;
    invoke<unknown>(read).then((answer) => { if (shown) setAllowed(consentsSchema.parse(answer)[key]); }).catch((cause: unknown) => console.error("Die Freigabe konnte nicht gelesen werden.", cause));
    return () => { shown = false; };
  }, [read, key]);
  const change = async (next: boolean) => {
    setAllowed(next);
    try { setAllowed(consentsSchema.parse(await invoke<unknown>(write, { [key]: next }))[key]); }
    catch (cause) { setAllowed(!next); toast.error(errorMessage(cause, "Die Freigabe konnte nicht geändert werden.")); }
  };
  return { allowed, change };
}
