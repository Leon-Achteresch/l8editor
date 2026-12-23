import { preloadable } from "@/lib/preloadable";
import { loadPropertyTexts } from "../inspector/lib/property-texts";

export const LazyEditorDialogs = preloadable(async () => {
  const [{ EditorDialogs }] = await Promise.all([import("../EditorDialogs"), loadPropertyTexts()]);
  return EditorDialogs;
});
