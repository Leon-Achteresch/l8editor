import type { StudioFoundSkill, StudioSkill, StudioSkillFileText, StudioSkillPreview } from "./studio-skill";

export interface StudioSkillItemProps {
  skill: StudioSkill;
}

export interface StudioFoundSkillsProps {
  found: StudioFoundSkill[];
}

export interface StudioSkillPreviewViewProps {
  preview: StudioSkillPreview;
}

export interface StudioSkillFileProps {
  file: StudioSkillFileText;
}

export interface StudioSkillSuggestionProps {
  source: string;
  why: string;
}

export interface DiffLine {
  kind: "same" | "added" | "removed" | "gap";
  text: string;
}
