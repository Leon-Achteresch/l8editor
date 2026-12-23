import { preloadable } from "@/lib/preloadable";
import { loadPropertyTexts } from "../inspector/lib/property-texts";

export const LazyEditorPanels = preloadable(async () => {
  const [{ EditorPanels }] = await Promise.all([import("../EditorPanels"), loadPropertyTexts()]);
  return EditorPanels;
});
