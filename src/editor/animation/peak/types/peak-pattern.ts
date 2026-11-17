import type { z } from "zod";
import type { peakPathSchema, peakPlanSchema, peakSettingsSchema, peakTargetSchema } from "../lib/peak-pattern";
import type { PropertyFieldProps } from "../../../inspector/types/properties";

export type PeakPath = z.infer<typeof peakPathSchema>;
export type PeakPlan = z.infer<typeof peakPlanSchema>;
export type PeakSettings = z.infer<typeof peakSettingsSchema>;
export type PeakTarget = z.infer<typeof peakTargetSchema>;

export interface PeakPatternProps extends PropertyFieldProps {
  dirty: boolean;
}

export interface PeakDialogProps extends PeakPatternProps {
  path: PeakPath;
}

export interface PeakFormProps extends PropertyFieldProps {
  path: PeakPath;
  onClose: () => void;
  onApplying: (applying: boolean) => void;
}
