import type { MotionPreset } from "../types/motion-preset";

export function motionPreset(preset: Partial<MotionPreset> & Pick<MotionPreset, "id" | "name" | "category">): MotionPreset {
  return {
    description: "", keywords: [], mode: "in", applies: "any", duration: 0.5, ease: "soft", eases: ["soft", "snappy", "linear"],
    directions: [], stagger: null, unit: null, order: null, strength: true, parallax: false, ...preset,
  };
}
