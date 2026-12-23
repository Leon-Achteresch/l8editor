import type { z } from "zod";
import type { timelineExportResultSchema, timelineImportResultSchema } from "../lib/timeline-interchange";
import type { ExecuteCommand } from "../../inspector/types/properties";
import type { Snapshot } from "../../types/editor";

export type TimelineInterchangeMode = "import" | "export";

export type TimelineImportResult = z.infer<typeof timelineImportResultSchema>;
export type TimelineExportResult = z.infer<typeof timelineExportResultSchema>;

export type TimelineInterchangeReport =
  | { kind: "import"; result: TimelineImportResult }
  | { kind: "export"; result: TimelineExportResult };

export interface TimelineExportRequest {
  comp: number;
  path: string;
  format: string;
  prerender: string;
}

export interface TimelineInterchangeDialogProps {
  mode: TimelineInterchangeMode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comp: Snapshot["comp"];
  generation: number;
  execute: ExecuteCommand;
}

export interface TimelineInterchangeReportProps {
  report: TimelineInterchangeReport;
  generation: number;
  execute: ExecuteCommand;
}

export interface TimelineInterchangeListProps {
  title: string;
  items: string[];
}

export interface TimelineInterchangeState {
  mode: TimelineInterchangeMode;
  open: boolean;
  run: number;
}
