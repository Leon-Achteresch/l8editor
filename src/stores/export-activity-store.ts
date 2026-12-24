import { create } from "zustand";
import type { ExportActivityState } from "@/types/export-activity";

export const useExportActivityStore = create<ExportActivityState>()((set) => ({
  running: false,
  start: () => set({ running: true }),
  finish: () => set({ running: false }),
}));
