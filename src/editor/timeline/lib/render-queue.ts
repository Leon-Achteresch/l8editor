import { z } from "zod";
import { engineCall } from "../../lib/engine";

const renderQueueSchema = z.object({ items: z.array(z.object({
  id: z.number(), compName: z.string().nullable(), statusLabel: z.string(), outputPath: z.string().nullable(),
  renderSettingsSummary: z.string(), outputModuleSummary: z.string(),
})), rendering: z.boolean() });

export async function loadRenderQueue() {
  return renderQueueSchema.parse(await engineCall("renderQueue.list"));
}
