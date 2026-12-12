import type { z } from "zod";
import type { variantPlanSchema, variantIssueSchema } from "../lib/variant-plan";
import type { Snapshot } from "../../types/editor";
import type { CsvTable } from "./csv-table";

export type VariantPlan = z.infer<typeof variantPlanSchema>;
export type VariantIssue = z.infer<typeof variantIssueSchema>;
export type VariantRow = VariantPlan["rows"][number];

export interface VariantRequest {
  comp: number;
  folder: string;
  format: string;
  columns: string[];
  rows: string[][];
  acceptWarnings?: boolean;
}

export interface VariantsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Snapshot["project"] | null;
  comp: Snapshot["comp"];
}

export interface VariantsTableProps {
  table: CsvTable;
  plan: VariantPlan;
}
