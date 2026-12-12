export type EditorStage = "empty" | "comp" | "selection";

export interface EditorStageState {
  stage: EditorStage;
  setStage: (stage: EditorStage) => void;
}

export interface EditorStageSource {
  comp: object | null;
  project: { selectedLayers: readonly number[] };
}
