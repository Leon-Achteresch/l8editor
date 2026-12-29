import type { LibraryEntry } from "../types/effect-library";
import type { MotionPreset } from "../types/motion-preset";

export function motionEntry(motion: MotionPreset): LibraryEntry {
  return {
    id: motion.id,
    key: `motion:${motion.id}`,
    name: motion.name,
    category: motion.category,
    description: motion.description,
    keywords: motion.keywords.join(" "),
    kind: motion.mode === "look" ? "look" : "preset",
    motion,
  };
}
