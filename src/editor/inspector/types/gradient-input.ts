import type { Dispatch, SetStateAction } from "react";

export interface GradientDraft extends Record<string, unknown> {
  colors: [number | "", [number | "", number | "", number | "", number | ""]][];
  opacities: [number | "", number | ""][];
}

export interface GradientInputProps {
  name: string;
  draft: string;
  busy: boolean;
  onChange: Dispatch<SetStateAction<string>>;
}

export type GradientSampleStop = [number | "", (number | "")[]];
