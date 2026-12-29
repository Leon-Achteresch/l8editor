import { AudioLines, Aperture, Blend, Clapperboard, Clock3, Contrast, Haze, Palette, ScanLine, Sparkles, Waves } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { LibraryEntry } from "../types/effect-library";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Unschärfe & Schärfe": Haze, Farbe: Palette, Verzerren: Waves, "Rauschen & Korn": Clapperboard, Kanäle: Contrast,
  Blenden: Blend, Erzeugen: Aperture, Freistellen: ScanLine, Audio: AudioLines, Zeit: Clock3,
};

export function libraryIcon({ category }: LibraryEntry): LucideIcon {
  return CATEGORY_ICONS[category] ?? Sparkles;
}
