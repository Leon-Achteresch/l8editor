import { RecoveryDialog } from "./RecoveryDialog";
import { useAutosaveReports } from "./hooks/use-autosave-reports";
import { useBackupRequests } from "./hooks/use-backup-requests";
import { useEditorStart } from "./hooks/use-editor-start";
import type { EditorSessionProps } from "./types/editor-session";

export function EditorSession(props: EditorSessionProps) {
  const { recovery, answer } = useEditorStart(props);
  useBackupRequests(props);
  useAutosaveReports();
  return recovery && <RecoveryDialog recovery={recovery} busy={props.busy} onRestore={() => void answer(true)} onDismiss={() => void answer(false)} />;
}
