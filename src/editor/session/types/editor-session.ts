import type { z } from "zod";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";
import type { startReportSchema } from "../lib/start-report";

export type StartReport = z.infer<typeof startReportSchema>;

export interface EditorSessionProps {
  snapshot: Snapshot | null;
  busy: boolean;
  execute: ExecuteCommand;
  onOverview: (notice?: string) => void;
}

export interface OlderBackupNoticeProps {
  project: Snapshot["project"] | undefined;
  execute: ExecuteCommand;
}

export interface RecoveryDialogProps {
  recovery: NonNullable<StartReport["recovery"]>;
  busy: boolean;
  onRestore: () => void;
  onDismiss: () => void;
}
