import { preloadable } from "@/lib/preloadable";

export const LazyEditorDialogs = preloadable(async () => (await import("../EditorDialogs")).EditorDialogs);
