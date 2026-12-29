import { commitEditorDrafts } from "@/editor/lib/editor-draft-commit";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { useRecordingStore } from "@/stores/recording-store";

const RECORDING = "Beende zuerst die Tonaufnahme.";
const DRAFT = "Die offene Eingabe konnte nicht übernommen werden.";

export function recordingBlocks() {
  if (!useRecordingStore.getState().recording) return false;
  toast.info(RECORDING, { id: "workspace-recording" });
  return true;
}

export async function mayLeaveWorkspace() {
  if (recordingBlocks()) return false;
  let reason = DRAFT;
  try { if (await commitEditorDrafts()) return !recordingBlocks(); }
  catch (cause) { reason = errorMessage(cause, DRAFT); }
  toast.warning(reason, { id: "workspace-draft" });
  return false;
}
