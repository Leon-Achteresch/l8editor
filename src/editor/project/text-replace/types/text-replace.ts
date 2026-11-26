import type { ReactNode } from "react";
import type { z } from "zod";
import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { useTextReplace } from "../hooks/use-text-replace";
import type { textSearchSchema, textReplacePlanSchema, textMatchSchema } from "../lib/text-replace";

export type TextSearch = z.infer<typeof textSearchSchema>;
export type TextSearchTarget = TextSearch["targets"][number];
export type TextHit = TextSearchTarget["hits"][number];
export type TextSkipped = TextSearch["unsupported"][number];
export type TextReplacePlan = z.infer<typeof textReplacePlanSchema>;
export type TextChange = TextReplacePlan["changes"][number];
export type TextMatch = z.infer<typeof textMatchSchema>;
export type TextReplaceTask = "search" | "preview" | "apply";
export type MarkKind = "hit" | "removed" | "inserted";
export interface TextRange { start: number; end: number }
export interface TextSegment { start: number; text: string; kind: MarkKind | null }
export type TextReplaceFlow = ReturnType<typeof useTextReplace>;
export interface TextReplaceComp { id: number; name: string }
export interface TextReplaceProps {
  comps: TextReplaceComp[];
  generation: number;
  revision: number;
  busy: boolean;
  execute: ExecuteCommand;
}
export interface TextReplaceFormProps extends TextReplaceProps { onDone: () => void; onApplying: (value: boolean) => void }
export interface TextReplaceSetupProps { comps: TextReplaceComp[]; flow: TextReplaceFlow }
export interface TextReplaceCompPickerProps { comps: TextReplaceComp[]; selected: number[]; disabled: boolean; onToggle: (id: number) => void }
export interface TextReplaceResultsProps { search: TextSearch; selected: TextMatch[]; disabled: boolean; onToggle: (match: TextMatch) => void; onSelectAll: (checked: boolean) => void }
export interface TextReplaceHitProps { target: TextSearchTarget; hit: TextHit; checked: boolean; disabled: boolean; onToggle: (match: TextMatch) => void }
export interface TextReplaceSkippedProps { search: TextSearch }
export interface TextReplacePlanProps { plan: TextReplacePlan }
export interface TextReplaceChangeProps { change: TextChange; target: TextSearchTarget; matches: TextMatch[]; replacement: string }
export interface TextReplaceMarkedTextProps { text: string; ranges: TextRange[]; kind: Exclude<MarkKind,"hit"> }
export interface TextReplaceFooterProps { flow: TextReplaceFlow }
export interface TextReplaceEmptyProps { title: string; children?: ReactNode }
