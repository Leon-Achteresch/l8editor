import { create } from "zustand";
import type { ExportActivityState } from "@/types/export-activity";

export const useExportActivityStore = create<ExportActivityState>()((set) => ({
  running: false,
  since: null,
  start: (since) => set({ running: true, since }),
  finish: () => set({ running: false }),
  reset: () => set({ running: false, since: null }),
}));
