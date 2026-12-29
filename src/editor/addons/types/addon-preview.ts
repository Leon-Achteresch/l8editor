import type { RefObject } from "react";
import type { z } from "zod";
import type { addonPlanSchema } from "../lib/addon-preview";
import type { EditorPixels } from "../../types/frame";
import type { AddonTarget, AddonValues } from "./addon-catalog";

export type AddonPlan = z.infer<typeof addonPlanSchema>;

export interface AddonPreviewRequest {
  target: AddonTarget;
  values: AddonValues;
}

export interface AddonPreviewEvents {
  onPlan: (plan: AddonPlan) => void;
  onFrame: (index: number, pixels: EditorPixels) => void;
}

export interface AddonPreviewState {
  canvas: RefObject<HTMLCanvasElement | null>;
  progress: RefObject<HTMLSpanElement | null>;
  plan: AddonPlan | null;
  error: string | null;
  pending: boolean;
  playing: boolean;
  toggle: () => void;
}

export interface AddonPreviewProps {
  name: string;
  preview: AddonPreviewState;
}
