import { useMediaQuery } from "./use-media-query";
import { useStudioLayoutStore } from "../lib/studio-layout-store";

const NARROW_STUDIO = "(max-width: 1100px)";

export function useStudioPanes() {
  const narrow = useMediaQuery(NARROW_STUDIO);
  const sidebar = useStudioLayoutStore((state) => state.sidebar);
  const preview = useStudioLayoutStore((state) => narrow ? state.narrowPreview : state.preview);
  const toggleSidebar = useStudioLayoutStore((state) => state.toggleSidebar);
  const toggle = useStudioLayoutStore((state) => state.togglePreview);
  return { narrow, sidebar, preview, toggleSidebar, togglePreview: () => toggle(narrow) };
}
