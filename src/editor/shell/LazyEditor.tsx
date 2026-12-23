import { preloadable } from "@/lib/preloadable";

export const LazyEditor = preloadable(async () => (await import("../Editor")).Editor);
