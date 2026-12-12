import type { z } from "zod";
import type { assistPreviewSchema, assistPropertySchema } from "../lib/keyframe-assist";
import type { ExecuteCommand } from "../../../inspector/types/properties";

export type KeyframeAssistMode = "smooth" | "wiggle";
export type AssistPreview = z.infer<typeof assistPreviewSchema>;
export type AssistProperty = z.infer<typeof assistPropertySchema>;
export type AssistPoint = AssistProperty["before"][number];

export interface KeyframeAssistState {
  mode: KeyframeAssistMode;
  open: boolean;
  run: number;
}

export interface KeyframeAssistDialogProps {
  mode: KeyframeAssistMode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedKeyCount: number;
  execute: ExecuteCommand;
}

export interface KeyframeAssistCurveProps {
  property: AssistProperty;
}
