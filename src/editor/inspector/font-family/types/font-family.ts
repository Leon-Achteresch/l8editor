import type { z } from "zod";
import type { fontFamilyPlanSchema } from "../lib/font-family";
import type { PropertyFieldProps, PropertyContext } from "../../types/properties";

export type FontFamilyPlan = z.infer<typeof fontFamilyPlanSchema>;
export interface FontFamilyTarget { comp: number; layer: number; prop: number }
export interface TextFontFamilyProps extends PropertyFieldProps { dirty: boolean }
export interface FontFamilyMappingProps { plan: FontFamilyPlan; context: PropertyContext }
