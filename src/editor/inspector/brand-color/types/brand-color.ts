import type { z } from "zod";
import type { PropertyFieldProps } from "../../types/properties";
import type { brandPlanSchema } from "../lib/brand-color";

export type BrandPlan = z.infer<typeof brandPlanSchema>;
export type BrandTarget = BrandPlan["target"];
export type BrandChoice = BrandPlan["choice"];
export type Rgba = BrandPlan["after"];

export interface BrandSwatchProps {
  color: Rgba;
}

export interface BrandColorBindingProps extends PropertyFieldProps {
  dirty: boolean;
}

export interface BrandColorFormProps extends BrandColorBindingProps {
  onApplying: (applying: boolean) => void;
  onClose: () => void;
}
