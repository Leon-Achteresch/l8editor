import { preloadable } from "@/lib/preloadable";

export const LazyEditorPanels = preloadable(async () => (await import("../EditorPanels")).EditorPanels);
