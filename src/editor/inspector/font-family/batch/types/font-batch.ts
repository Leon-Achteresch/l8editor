import type { ReactNode } from "react";
import type { z } from "zod";
import type { StoreApi } from "zustand";
import type { FontFamilyTarget } from "../../types/font-family";
import type { PropertyContext } from "../../../types/properties";
import type { fontBatchPlanSchema } from "../lib/font-batch";

export type FontBatchPlan = z.infer<typeof fontBatchPlanSchema>;
export interface FontBatchChoice { source: number; style: string | null }
export interface FontBatchEntry extends FontFamilyTarget { name: string }
export interface FontBatchState {
  entries: FontBatchEntry[];
  toggle: (entry: FontBatchEntry) => void;
  remove: (entry: FontFamilyTarget) => void;
  clear: () => void;
}
export type FontBatchStore = StoreApi<FontBatchState>;
export interface FontBatchProviderProps { children: ReactNode; generation: number }
export interface FontBatchDialogProps { entries: FontBatchEntry[]; context: PropertyContext; onClose: () => void; remove: (entry: FontFamilyTarget) => void }
export interface FontBatchMappingProps { plan: FontBatchPlan; context: PropertyContext; onDone: () => void; onApplying: (value: boolean) => void; remove: (entry: FontFamilyTarget) => void }
