import type { z } from "zod";
import type { renderQueueSchema } from "../../timeline/lib/render-queue";
import type { ExecuteCommand } from "../../inspector/types/properties";

export interface ExportProgressProps {
  queue: z.infer<typeof renderQueueSchema>;
  execute: ExecuteCommand;
}

export type ExportQueueSummaryProps = Pick<ExportProgressProps["queue"], "items">;
