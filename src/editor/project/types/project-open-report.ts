import type { z } from "zod";
import type { projectOpenReportSchema } from "../lib/project-open-report";

export type ProjectOpenReport = z.infer<typeof projectOpenReportSchema>;
