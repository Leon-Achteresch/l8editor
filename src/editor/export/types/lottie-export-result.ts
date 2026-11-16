import type { z } from "zod";
import type { lottieExportResultSchema } from "../lib/lottie-export-result";

export type LottieExportResult = z.infer<typeof lottieExportResultSchema>;

export interface LottieExportReport {
  actionId: number;
  result: LottieExportResult;
}
