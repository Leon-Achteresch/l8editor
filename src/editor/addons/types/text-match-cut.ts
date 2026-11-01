import type { z } from "zod";
import type { textMatchCutSchema } from "../lib/text-match-cut-settings";

export type TextMatchCutSettings = z.infer<typeof textMatchCutSchema>;
export type MeasureText = (text: string, font: string, size: number) => number;

export interface MatchCutScene {
  index: number;
  start: number;
  end: number;
  font: string;
  size: number;
  leading: number;
  x: number;
  y: number;
  lines: string[];
  highlightWidth: number;
  highlightHeight: number;
}

export interface MatchCutPlan {
  settings: TextMatchCutSettings;
  width: number;
  height: number;
  frameRate: number;
  paper: string;
  ink: string;
  scenes: MatchCutScene[];
}

export interface MatchCutPreviewProps {
  plan: MatchCutPlan | null;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
}
