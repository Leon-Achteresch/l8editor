import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { previewSettingsSchema } from "../../playback/lib/preview-plan";
import type { PreviewPanelProps } from "../types/preview-panel";

const settingsSchema = previewSettingsSchema.extend({
  range: z.string().default("workAreaExtended"), playFrom: z.string().default("currentTime"),
});

export function usePreviewSettings({ comp, time, execute }: Pick<PreviewPanelProps, "comp" | "time" | "execute">) {
  const [changeError, setChangeError] = useState<Error | null>(null);
  const [changing, setChanging] = useState(false);
  const locked = useRef(false);
  const settings = useQuery({
    queryKey: ["engine", "preview-settings", comp?.id, comp?.duration, time],
    queryFn: async () => settingsSchema.parse(await engineCall("playback.settings.get", { shortcut: "spacebar" })),
    enabled: Boolean(comp), retry: false,
  });
  const change = async (values: Record<string, unknown>) => {
    if (locked.current) return;
    locked.current = true;
    setChanging(true);
    setChangeError(null);
    try {
      if (!await execute("playback.settings.set", { shortcut: "spacebar", ...values })) throw new Error("Vorschauoptionen konnten nicht gespeichert werden.");
      await settings.refetch();
    } catch (cause) {
      setChangeError(cause instanceof Error ? cause : new Error("Vorschauoptionen konnten nicht gespeichert werden."));
    } finally { locked.current = false; setChanging(false); }
  };
  return { ...settings, change, changing, isError: settings.isError || changeError !== null, error: changeError ?? settings.error };
}
