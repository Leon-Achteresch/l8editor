import type { EditorStage, EditorStageSource } from "@/types/editor-stage";

export function editorStage(snapshot: EditorStageSource | null): EditorStage {
  if (!snapshot?.comp) return "empty";
  return snapshot.project.selectedLayers.length > 0 ? "selection" : "comp";
}
