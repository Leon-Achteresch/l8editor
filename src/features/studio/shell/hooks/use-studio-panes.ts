import { mayLeaveWorkspace } from "../lib/leave-workspace";
import { useStudioLayoutStore } from "../lib/studio-layout-store";
import { useMediaQuery, useNarrowQuery } from "./use-media-query";

export function useStudioPanes() {
  const measured = useMediaQuery(useNarrowQuery());
  const narrow = useStudioLayoutStore((state) => state.narrow) ?? measured;
  const sidebar = useStudioLayoutStore((state) => state.sidebar);
  const preview = useStudioLayoutStore((state) => narrow ? state.narrowPreview : state.preview);
  const toggleSidebar = useStudioLayoutStore((state) => state.toggleSidebar);
  const showPreview = useStudioLayoutStore((state) => state.showPreview);
  const togglePreview = async () => { if (!preview || await mayLeaveWorkspace()) showPreview(narrow, !preview); };
  return { narrow, sidebar, preview, toggleSidebar, togglePreview: () => void togglePreview() };
}
