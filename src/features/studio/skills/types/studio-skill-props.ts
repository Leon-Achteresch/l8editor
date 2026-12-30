import type { StudioSkill, StudioSkillChange, StudioSkillPreview } from "./studio-skill";

export interface StudioSkillItemProps {
  skill: StudioSkill;
}

export interface StudioSkillPreviewViewProps {
  preview: StudioSkillPreview;
}

export interface StudioSkillFileProps {
  change: StudioSkillChange;
  marked: boolean;
}

export interface StudioSkillSuggestionProps {
  source: string;
  reason: string;
}

export interface DiffLine {
  kind: "same" | "added" | "removed" | "gap";
  text: string;
}
