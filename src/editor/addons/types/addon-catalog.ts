import type { z } from "zod";
import type { addonFieldSchema, addonSchema, addonStateSchema } from "../lib/addon-catalog";

export type AddonField = z.infer<typeof addonFieldSchema>;
export type Addon = z.infer<typeof addonSchema>;
export type AddonState = z.infer<typeof addonStateSchema>;
export type AddonValues = Record<string, unknown>;
export type AddonRow = Record<string, unknown>;

export type AddonLimits = Pick<AddonField, "min" | "max">;

export interface AddonFormatRules {
  placed: boolean;
  fits: boolean;
}

export interface AddonTarget {
  id: string;
  layer?: number;
  comp?: number;
}
