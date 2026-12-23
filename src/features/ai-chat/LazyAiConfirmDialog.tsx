import { preloadable } from "@/lib/preloadable";

export const LazyAiConfirmDialog = preloadable(async () => (await import("./AiConfirmDialog")).AiConfirmDialog);
