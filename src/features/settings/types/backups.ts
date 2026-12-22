import type { z } from "zod";
import type { backupListSchema } from "../lib/backups";

export type BackupList = z.infer<typeof backupListSchema>;
