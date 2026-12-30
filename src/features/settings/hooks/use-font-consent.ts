import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { z } from "zod";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";

const consentSchema = z.object({ googleFonts: z.boolean() });

export function useFontConsent() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isTauri()) return;
    let shown = true;
    invoke<unknown>("studio_font_consent").then(
      (answer) => { if (shown) setAllowed(consentSchema.parse(answer).googleFonts); },
      (cause: unknown) => console.error("Die Freigabe für Schriften konnte nicht gelesen werden.", cause),
    );
    return () => { shown = false; };
  }, []);
  const change = async (googleFonts: boolean) => {
    setAllowed(googleFonts);
    try { setAllowed(consentSchema.parse(await invoke<unknown>("studio_font_consent_set", { googleFonts })).googleFonts); }
    catch (cause) { setAllowed(!googleFonts); toast.error(errorMessage(cause, "Die Freigabe konnte nicht geändert werden.")); }
  };
  return { allowed, change };
}
