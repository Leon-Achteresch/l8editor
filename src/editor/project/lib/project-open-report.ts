import { z } from "zod";

export const projectOpenReportSchema = z.object({
  path: z.string().min(1),
  savedBy: z.string().nullable(),
  repaired: z.array(z.string()),
  newerVersion: z.boolean(),
  unreadFiles: z.array(z.string()).optional(),
}).refine((report) => !report.newerVersion || Boolean(report.savedBy), "Eine neuere Version benötigt eine Speicherversion.");
