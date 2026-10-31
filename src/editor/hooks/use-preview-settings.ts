import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { engineCall } from "../lib/engine";
import { previewSettingsSchema } from "../playback/lib/preview-plan";
import type { PreviewPanelProps } from "../types/preview-panel";

const settingsSchema = previewSettingsSchema.extend({
  range: z.string().default("workAreaExtended"), playFrom: z.string().default("currentTime"),
});

export function usePreviewSettings({ comp, time, execute }: Pick<PreviewPanelProps, "comp" | "time" | "execute">) {
  const settings = useQuery({
    queryKey: ["engine", "preview-settings", comp?.id, comp?.duration, time],
    queryFn: async () => settingsSchema.parse(await engineCall("playback.settings.get", { shortcut: "spacebar" })),
    enabled: Boolean(comp), retry: false,
  });
  const change = async (values: Record<string, unknown>) => {
    if (await execute("playback.settings.set", { shortcut: "spacebar", ...values })) await settings.refetch();
  };
  return { ...settings, change };
}
