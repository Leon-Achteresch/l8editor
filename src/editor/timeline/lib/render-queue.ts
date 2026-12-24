import { z } from "zod";
import { engineCall } from "../../lib/engine";
import { exportFailureText } from "../../export/lib/export-failure-text";
import { renderTemplateLabel } from "./render-template-label";

const labels: Record<string, string> = {
  Done: "Export abgeschlossen",
  Failed: "Export fehlgeschlagen",
  Rendering: "Wird exportiert",
  Queued: "Wartet",
  UserStopped: "Abgebrochen",
  Unqueued: "Pausiert",
  NeedsOutput: "Ziel fehlt",
};
const itemSchema = z
  .object({
    id: z.number(),
    compName: z.string().nullable(),
    status: z.union([z.string(), z.object({ Failed: z.string() })]).optional(),
    statusLabel: z.string(),
    outputPath: z.string().nullable(),
    renderSettingsSummary: z.string().transform(renderTemplateLabel),
    outputModuleSummary: z.string().transform(renderTemplateLabel),
    extraOutputs: z
      .array(
        z.object({ summary: z.string().transform(renderTemplateLabel), outputPath: z.string().nullable() }),
      )
      .default([]),
    keptOutputs: z.array(z.object({ wanted: z.string(), path: z.string() })).default([]),
  })
  .transform((item) => {
    const labelKey = item.statusLabel.replaceAll(" ", "");
    const status = typeof item.status === "string" ? item.status : item.status ? "Failed"
      : Object.hasOwn(labels, labelKey) ? labelKey : undefined;
    return {
      ...item,
      status,
      failure: typeof item.status === "object" ? exportFailureText(item.status.Failed) : undefined,
      statusLabel: labels[status ?? labelKey] ?? labels[labelKey] ?? item.statusLabel,
    };
  });

export const renderQueueSchema = z.object({
  items: z.array(itemSchema),
  rendering: z.boolean(),
  progress: z
    .object({
      current: z.number().int().nonnegative().nullable().optional(),
      items_done: z.number().int().nonnegative().optional(),
      items_total: z.number().int().nonnegative().optional(),
      done: z.number(),
      total: z.number(),
      elapsed: z.number(),
      remaining: z.number().nullable(),
    })
    .nullable()
    .optional(),
});

export async function loadRenderQueue() {
  return renderQueueSchema.parse(await engineCall("renderQueue.list", { summary: true }));
}
