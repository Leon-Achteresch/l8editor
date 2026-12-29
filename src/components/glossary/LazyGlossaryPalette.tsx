import { preloadable } from "@/lib/preloadable";

export const LazyGlossaryPalette = preloadable(async () => (await import("./GlossaryPalette")).GlossaryPalette);
