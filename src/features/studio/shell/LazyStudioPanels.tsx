import { preloadable } from "@/lib/preloadable";
import { loadPropertyTexts } from "@/editor/inspector/lib/property-texts";

export const LazyStudioPanels = preloadable(async () => {
  const [{ StudioPanels }] = await Promise.all([import("../StudioPanels"), loadPropertyTexts()]);
  return StudioPanels;
});
