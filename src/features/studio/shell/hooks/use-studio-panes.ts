import { useState } from "react";
import { useRecordingStore } from "@/stores/recording-store";
import { mayLeaveWorkspace } from "../lib/leave-workspace";
import { useMediaQuery } from "./use-media-query";
import { useStudioLayoutStore } from "../lib/studio-layout-store";

const NARROW_STUDIO = "(max-width: 1100px)";

export function useStudioPanes() {
  const measured = useMediaQuery(NARROW_STUDIO);
  const recording = useRecordingStore((state) => state.recording);
  const [narrow, setNarrow] = useState(measured);
  if (!recording && narrow !== measured) setNarrow(measured);
  const sidebar = useStudioLayoutStore((state) => state.sidebar);
  const preview = useStudioLayoutStore((state) => narrow ? state.narrowPreview : state.preview);
  const toggleSidebar = useStudioLayoutStore((state) => state.toggleSidebar);
  const showPreview = useStudioLayoutStore((state) => state.showPreview);
  const togglePreview = async () => { if (!preview || await mayLeaveWorkspace()) showPreview(narrow, !preview); };
  return { narrow, sidebar, preview, toggleSidebar, togglePreview: () => void togglePreview() };
}
