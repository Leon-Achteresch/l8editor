import type { z } from "zod";
import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { textSearchSchema, textReplacePlanSchema, textMatchSchema } from "../lib/text-replace";

export type TextSearch = z.infer<typeof textSearchSchema>;
export type TextReplacePlan = z.infer<typeof textReplacePlanSchema>;
export type TextMatch = z.infer<typeof textMatchSchema>;
export interface TextReplaceProps {
  comps: { id: number; name: string }[];
  generation: number;
  revision: number;
  busy: boolean;
  execute: ExecuteCommand;
}
export interface TextReplaceFormProps extends TextReplaceProps { onDone: () => void; onApplying: (value: boolean) => void }
export interface TextReplaceResultsProps { search: TextSearch; selected: TextMatch[]; disabled: boolean; onToggle: (match: TextMatch) => void }
