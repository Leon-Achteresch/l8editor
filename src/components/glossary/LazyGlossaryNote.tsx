import { preloadable } from "@/lib/preloadable";

export const LazyGlossaryNote = preloadable(async () => (await import("./GlossaryNote")).GlossaryNote);
