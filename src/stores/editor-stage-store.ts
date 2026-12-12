import { create } from "zustand";
import type { EditorStageState } from "@/types/editor-stage";

export const useEditorStageStore = create<EditorStageState>()((set) => ({
  stage: "empty",
  setStage: (stage) => set({ stage }),
}));
