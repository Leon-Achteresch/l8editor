import { toast } from "@/lib/toast";
import { useEditorSettings } from "@/stores/editor-settings-store";

const TOAST_ID = "timeline-snapping";

export function toggleSnapping() {
  const { timeline, change } = useEditorSettings.getState();
  change("timeline", { snapping: !timeline.snapping });
  toast.info(timeline.snapping ? "Einrasten aus" : "Einrasten an", { id: TOAST_ID });
}
